import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './bottom-nav.html',
  styleUrl: './bottom-nav.css'
})
export class BottomNav implements OnInit {
  private readonly router: Router;

  constructor(
    router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.router = router;
  }

  ngOnInit(): void {
    // Subscribe to router changes to update active state
    this.router.events.subscribe(() => {
      this.cdr.markForCheck();
    });
  }

  onNavItemClick(): void {
    // La navegación la gestiona routerLink (el anchor ya lleva su ruta);
    // aquí solo forzamos la detección de cambios para refrescar al
    // instante el estado activo de la barra.
    this.cdr.markForCheck();
  }
}