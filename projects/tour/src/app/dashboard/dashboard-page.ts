import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Widget } from '../widget/widget';

@Component({
  selector: 'tour-dashboard-page',
  imports: [RouterLink, Widget],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  protected readonly invoices = [
    { id: 'INV-1042', customer: 'Northwind Traders', status: 'Paid', amount: '$4,800' },
    { id: 'INV-1041', customer: 'Bluebird Studio', status: 'Due in 3 days', amount: '$1,250' },
    { id: 'INV-1040', customer: 'Harbor & Pine', status: 'Paid', amount: '$2,975' },
    { id: 'INV-1039', customer: 'Fieldstone Co.', status: 'Overdue', amount: '$640' },
    { id: 'INV-1038', customer: 'Lumen Print', status: 'Paid', amount: '$3,120' },
    { id: 'INV-1037', customer: 'Alder & Birch', status: 'Paid', amount: '$980' },
    { id: 'INV-1036', customer: 'Quill Labs', status: 'Due in 9 days', amount: '$5,400' },
  ];
}
