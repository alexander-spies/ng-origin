#!/usr/bin/env bash
# Releases ng-origin to npm. Adapted from ng-prism's scripts/publish.sh, for one package and without beta releases.
#   npm run publish                    menu: patch, minor or major release, publish the current version, dry run
#   npm run publish -- github-release  only the GitHub release of the current version, after a push finished by hand
# The version and CHANGELOG steps live in scripts/release.mjs, which has tests.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

# npm's public registry, and the npm config that holds its token. The user's own ~/.npmrc may belong to another
# registry (and may not be writable), and this repo's .npmrc is tracked, so every registry call names both: the token
# lives in .npmrc.publish, which git ignores. `npm login` creates it on the first release.
REGISTRY="https://registry.npmjs.org/"
USERCONFIG="$ROOT_DIR/.npmrc.publish"

# The only files a release changes and commits.
RELEASE_FILES=(projects/ng-origin/package.json CHANGELOG.md)
REVERT="git checkout -- projects/ng-origin/package.json CHANGELOG.md"

# ─── Colors ───
MAGENTA='\033[0;35m'
BLUE='\033[0;34m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
DIM='\033[2m'
RESET='\033[0m'

info()  { echo -e "${BLUE}▸${RESET} $1" >&2; }
ok()    { echo -e "${GREEN}✔${RESET} $1" >&2; }
warn()  { echo -e "${YELLOW}⚠${RESET} $1" >&2; }
err()   { echo -e "${RED}✘${RESET} $1" >&2; }
header(){ echo -e "\n${MAGENTA}━━━ $1 ━━━${RESET}\n" >&2; }

release() { node scripts/release.mjs "$@"; }

current_version() { release version; }

# ─── Menu ───
show_menu() {
  local version
  version=$(current_version)

  echo -e "\n${MAGENTA}◈ ng-origin publish${RESET}  ${DIM}v${version}${RESET}\n"
  echo "  1) Patch release    (bug fixes)"
  echo "  2) Minor release    (new features, backward compatible)"
  echo "  3) Major release    (the next Angular major; ng-origin's major follows Angular's)"
  echo "  4) Publish current  (no version bump, for a version that is not on npm yet)"
  echo "  5) Dry run          (build + pack, no publish)"
  echo ""
  echo -e "  ${DIM}0) Exit${RESET}"
  echo ""
}

# ─── Checks ───
# Every `if … then exit 1; fi` here is spelled out: a bare `[[ … ]] && exit 1` as a function's last command returns 1
# when the answer is yes, and set -e would then end the script without a word.
preflight_checks() {
  local answer branch behind others
  header "Preflight checks"

  if ! npm whoami --registry="$REGISTRY" --userconfig="$USERCONFIG" &>/dev/null; then
    warn "Not logged in to npm"
    echo ""
    read -rp "  Run npm login? (y/n) " answer
    if [[ "$answer" != "y" ]]; then
      err "Cannot publish without npm login"
      exit 1
    fi
    npm login --registry="$REGISTRY" --userconfig="$USERCONFIG"
  fi
  ok "npm authenticated as $(npm whoami --registry="$REGISTRY" --userconfig="$USERCONFIG")"

  branch=$(git rev-parse --abbrev-ref HEAD)
  if [[ "$branch" != "main" ]]; then
    warn "On branch $branch, not main"
    read -rp "  Continue on $branch? (y/n) " answer
    if [[ "$answer" != "y" ]]; then exit 1; fi
  fi

  # A stale checkout would publish a build without the changes merged on GitHub, and its push would be rejected only
  # after npm has the version.
  if ! git fetch -q origin "$branch"; then
    err "Could not fetch origin/$branch, so there is no telling whether $branch is up to date"
    exit 1
  fi
  behind=$(git rev-list --count "HEAD..origin/$branch")
  if [[ "$behind" != "0" ]]; then
    err "$branch is $behind commit(s) behind origin/$branch: pull first"
    exit 1
  fi
  ok "$branch is up to date with origin/$branch"

  # Other changes would be built and published, but not be in the release commit or the tag.
  others=$(git status --porcelain -- . ':(exclude)projects/ng-origin/package.json' ':(exclude)CHANGELOG.md')
  if [[ -n "$others" ]]; then
    err "These changes would be published but not be in the release commit or tag:"
    echo "$others" >&2
    err "Commit or stash them first"
    exit 1
  fi
  if [[ -n "$(git status --porcelain -- "${RELEASE_FILES[@]}")" ]]; then
    info "Uncommitted changes in the release files go into the release commit"
  else
    ok "Working directory clean"
  fi
}

# Whether npm already has this version. A missing package or version makes `npm view` fail, which reads as no.
already_published() {
  local version="$1" found
  found=$(npm view "ng-origin@$version" version --registry="$REGISTRY" --userconfig="$USERCONFIG" 2>/dev/null) || return 1
  [[ "$found" == "$version" ]]
}

# ─── Tests + build ───
# `npm run ci` lints, tests, builds dist/ng-origin and checks the package and the production bundle.
run_checks() {
  local bumped="$1"
  header "Running checks (npm run ci)"

  if ! npm run ci; then
    err "Checks failed, nothing published"
    if [[ "$bumped" == "yes" ]]; then
      warn "The version bump stays in the working tree. Undo it with: $REVERT"
    fi
    exit 1
  fi
  ok "Checks passed"
}

dry_run() {
  header "Dry run: package contents"
  (cd dist/ng-origin && npm pack --dry-run)
}

confirm_publish() {
  local answer
  echo ""
  read -rp "  Ready to publish ng-origin@$1? (y/n) " answer
  [[ "$answer" == "y" ]]
}

# ─── Publish ───
# From the build, never from projects/ng-origin. A failed publish (2FA, an expired token) names the way back: option 4
# publishes the version as it now stands.
publish_package() {
  local version="$1" bumped="$2"
  header "Publishing ng-origin@$version"
  if ! (cd dist/ng-origin && npm publish --registry="$REGISTRY" --userconfig="$USERCONFIG"); then
    err "npm publish failed, ng-origin@$version is not on npm"
    if [[ "$bumped" == "yes" ]]; then
      warn "The bump stays in the working tree. Once npm works, resume with option 4 (Publish current), or undo it with: $REVERT"
    else
      warn "Fix the cause, then run option 4 (Publish current) again"
    fi
    exit 1
  fi
  ok "ng-origin@$version published"
}

# ─── Release commit ───
# Only the release files, even when other changes are staged. A failing commit stops the release before the tag,
# which would otherwise land on the previous commit.
commit_release() {
  local version="$1"

  git add "${RELEASE_FILES[@]}"
  if git diff --cached --quiet -- "${RELEASE_FILES[@]}"; then
    info "Nothing to commit, tagging the current HEAD"
    return
  fi
  git commit -m "release: v$version" -- "${RELEASE_FILES[@]}" || {
    err "git commit failed, so v$version is not tagged. The package is already on npm: fix the commit, then tag and push by hand."
    exit 1
  }
}

# ─── Git tag + push + GitHub release ───
tag_and_push() {
  local version="$1" branch
  branch=$(git rev-parse --abbrev-ref HEAD)

  header "Git tag + push (branch: $branch)"

  commit_release "$version"
  git tag "v$version" -m "Release v$version"

  push_and_release "$version" "$branch"
}

# Whatever stops the release after the tag (a declined prompt, a failed push) names the steps left. Under set -e a
# failed push would otherwise end the script on the spot, with nothing saying that the tag is unpushed and the GitHub
# release missing. Pushes the branch and this release's tag only.
push_and_release() {
  local version="$1" branch="$2" answer
  local finish="git push origin $branch v$version && npm run publish -- github-release"

  echo ""
  read -rp "  Push to origin/$branch with tag v$version? (y/n) " answer
  if [[ "$answer" != "y" ]]; then
    warn "Skipped push. Finish by hand: $finish"
    return
  fi

  git push origin "$branch" "v$version" || {
    err "git push failed. v$version is on npm and tagged locally; finish by hand: $finish"
    exit 1
  }
  ok "Pushed v$version to origin/$branch"

  create_github_release "$version"
}

# The release notes are the version's CHANGELOG section, so they say what the package's CHANGELOG says.
# `--verify-tag` stops gh from creating a missing tag on the default branch instead.
create_github_release() {
  local version="$1" tag="v$1" notes

  if ! command -v gh &>/dev/null; then
    warn "gh CLI not found, skipping the GitHub release"
    return
  fi

  header "Creating GitHub release $tag"

  notes=$(release notes "$version") || {
    err "No release notes for $version, so no GitHub release"
    exit 1
  }

  gh release create "$tag" --title "$tag" --notes "$notes" --verify-tag --latest || {
    err "gh release create failed. Once that is sorted out: npm run publish -- github-release"
    exit 1
  }

  ok "GitHub release $tag created"
}

# ─── Main ───
main() {
  local choice version

  # `npm run publish --dry-run`, or `npm publish` in the root (npm runs this script as the private package's publish
  # lifecycle, and a dry run gets past the private check), would turn the inner `npm publish` into a dry run while the
  # script still commits, tags, pushes and creates the GitHub release.
  if [[ "${npm_config_dry_run:-}" == "true" || "${npm_command:-}" == "publish" ]]; then
    err "Run 'npm run publish' without flags, and choose 5 for a dry run"
    exit 1
  fi

  if [[ "${1:-}" == "github-release" ]]; then
    version=$(current_version) || { err "Could not read the current version"; exit 1; }
    create_github_release "$version"
    return
  fi

  show_menu
  read -rp "  Select: " choice

  case "$choice" in
    1|2|3)
      local bump_type
      case "$choice" in
        1) bump_type="patch" ;;
        2) bump_type="minor" ;;
        3) bump_type="major" ;;
      esac

      preflight_checks

      # Staged as they are now, so the revert line brings them back with any CHANGELOG entries not yet committed.
      git add "${RELEASE_FILES[@]}"

      header "Bumping the $bump_type version"
      version=$(release bump "$bump_type") || { err "Version not bumped, nothing changed"; exit 1; }
      ok "ng-origin -> $version (projects/ng-origin/package.json, CHANGELOG.md)"

      if already_published "$version"; then
        err "ng-origin@$version is already on npm"
        warn "Undo the bump with: $REVERT"
        exit 1
      fi

      run_checks yes
      dry_run

      if ! confirm_publish "$version"; then
        warn "Aborted. The bump stays in the working tree; undo it with: $REVERT"
        exit 0
      fi

      publish_package "$version" yes
      tag_and_push "$version"

      echo ""
      ok "Release v$version complete!"
      echo -e "  ${DIM}https://www.npmjs.com/package/ng-origin${RESET}"
      ;;

    4)
      version=$(current_version) || { err "Could not read the current version"; exit 1; }
      release check "$version" || { err "Add a CHANGELOG section for $version first"; exit 1; }

      if already_published "$version"; then
        err "ng-origin@$version is already on npm. Choose a patch, minor or major release for a new version."
        exit 1
      fi

      preflight_checks
      run_checks no
      dry_run

      if ! confirm_publish "$version"; then
        warn "Aborted."
        exit 0
      fi

      publish_package "$version" no

      # The first release of a version gets its tag and GitHub release here; a tag that exists already is left alone.
      if git rev-parse -q --verify "refs/tags/v$version" >/dev/null; then
        info "Tag v$version exists, skipping the tag and the GitHub release"
      else
        tag_and_push "$version"
      fi

      echo ""
      ok "Published ng-origin@$version"
      echo -e "  ${DIM}https://www.npmjs.com/package/ng-origin${RESET}"
      ;;

    5)
      header "Dry run"
      npm run build:lib
      npm run pack:check
      dry_run
      ok "Dry run complete, nothing published"
      ;;

    0)
      exit 0
      ;;

    *)
      err "Invalid choice"
      exit 1
      ;;
  esac
}

main "$@"
