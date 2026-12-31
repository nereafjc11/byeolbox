import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { CommunityCatalogItem, CommunityCatalogService } from '../../services/community-catalog.service';
import { CatalogoDinamico } from './catalogo-dinamico';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('CatalogoDinamico', () => {
  it('renderiza respuestas async automáticamente y vuelve a cargar al cambiar la categoría', async () => {
    const paramMap = new BehaviorSubject(convertToParamMap({ categoria: 'skincare' }));
    const skincareResponse = deferred<CommunityCatalogItem[]>();
    const musicResponse = deferred<CommunityCatalogItem[]>();
    const list = vi.fn((category: string) =>
      category === 'skincare' ? skincareResponse.promise : musicResponse.promise
    );

    const skincareItem: CommunityCatalogItem = {
      id: 'skincare-1',
      created_by: 'user-1',
      category_slug: 'skincare',
      content_type: 'skincare',
      title: 'Crema de día',
      original_title: null,
      release_year: null,
      overview: 'Hidratante ligera',
      poster_url: null,
      country: null,
      genres: [],
      tmdb_id: null,
      details: { brand: 'Marca Solar', productType: 'Hidratantes' },
      created_at: '2026-01-01T00:00:00.000Z',
    };
    const musicItem: CommunityCatalogItem = {
      ...skincareItem,
      id: 'music-1',
      category_slug: 'musica',
      content_type: 'music',
      title: 'Luz de estrellas',
      details: { artist: 'Grupo Noche', releaseKind: 'Álbum' },
    };

    await TestBed.configureTestingModule({
      imports: [CatalogoDinamico],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: CommunityCatalogService, useValue: { list } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CatalogoDinamico);
    fixture.autoDetectChanges();
    fixture.detectChanges();

    expect(list).toHaveBeenNthCalledWith(1, 'skincare');
    expect(fixture.nativeElement.textContent).toContain('Cargando skincare y belleza...');

    skincareResponse.resolve([skincareItem]);
    await vi.waitFor(() => expect(fixture.componentInstance.loading).toBe(false));
    await fixture.whenStable();

    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Crema de día');
    expect(fixture.nativeElement.textContent).toContain('Marca Solar');
    expect(fixture.nativeElement.textContent).toContain('Hidratantes');

    paramMap.next(convertToParamMap({ categoria: 'musica' }));
    await fixture.whenStable();
    expect(list).toHaveBeenNthCalledWith(2, 'music');

    musicResponse.resolve([musicItem]);
    await vi.waitFor(() => expect(fixture.componentInstance.loading).toBe(false));
    await fixture.whenStable();

    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Luz de estrellas');
    expect(fixture.nativeElement.textContent).toContain('Grupo Noche');
    expect(fixture.nativeElement.textContent).not.toContain('Crema de día');
  });

  it('muestra el estado vacío tras una respuesta async vacía, sin detección manual posterior', async () => {
    const response = deferred<CommunityCatalogItem[]>();
    const list = vi.fn(() => response.promise);
    await TestBed.configureTestingModule({
      imports: [CatalogoDinamico],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: new BehaviorSubject(convertToParamMap({ categoria: 'skincare' })) },
        },
        { provide: CommunityCatalogService, useValue: { list } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CatalogoDinamico);
    fixture.autoDetectChanges();
    fixture.detectChanges();

    response.resolve([]);
    await vi.waitFor(() => expect(fixture.componentInstance.loading).toBe(false));
    await fixture.whenStable();

    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('No hemos encontrado resultados');
  });

  it('muestra el estado de error tras un rechazo async, sin detección manual posterior', async () => {
    const response = deferred<CommunityCatalogItem[]>();
    const list = vi.fn(() => response.promise);
    await TestBed.configureTestingModule({
      imports: [CatalogoDinamico],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: new BehaviorSubject(convertToParamMap({ categoria: 'skincare' })) },
        },
        { provide: CommunityCatalogService, useValue: { list } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CatalogoDinamico);
    fixture.autoDetectChanges();
    fixture.detectChanges();

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    response.reject(new Error('offline'));
    await vi.waitFor(() => expect(fixture.componentInstance.loading).toBe(false));
    await fixture.whenStable();

    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No hemos podido cargar el catálogo');
    consoleError.mockRestore();
  });
});
