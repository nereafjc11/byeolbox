import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="not-found">
      <span class="not-found-code">404</span>
      <h1>No encontramos esta página</h1>
      <p>Puede que el enlace haya cambiado o que la dirección no sea correcta.</p>
      <a routerLink="/home">Volver al inicio</a>
    </main>
  `,
  styles: [`
    :host{display:grid;min-height:100dvh;place-items:center;padding:24px;background:#f7f2f9;color:#3b1e4a;font-family:inherit}
    .not-found{max-width:520px;text-align:center}.not-found-code{color:#7a4f8a;font-size:clamp(64px,18vw,112px);font-weight:800;line-height:1}
    h1{margin:16px 0 8px;font-size:clamp(24px,6vw,36px)}p{margin:0 auto 24px;color:#625568;line-height:1.6}
    a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 20px;border-radius:12px;background:#3b1e4a;color:#fff;text-decoration:none;font-weight:700}
    a:focus-visible{outline:3px solid #7a4f8a;outline-offset:3px}
    @media(prefers-color-scheme:dark){:host{background:#493052;color:#fff}p{color:#e7d5ea}a{background:#e7d5ea;color:#3b1e4a}}
  `],
})
export class NotFound {}
