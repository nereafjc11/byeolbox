import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-identity-header',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './identity-header.html',
  styleUrl: './identity-header.css'
})
export class IdentityHeader {
  @Input() coverUrl: string | null = null;
  @Input() avatarUrl: string | null = null;
  @Input() title = '';
  @Input() handle = '';
  @Input() description = '';
  @Input() eyebrow = '';
  @Input() fallbackIcon = 'user';
}
