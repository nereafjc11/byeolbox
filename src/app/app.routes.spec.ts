import { routes } from './app.routes';

describe('rutas principales de Byeolbox', () => {
  const shell = routes.find(route => route.path === '');

  it('resuelve Comunidad como página propia y conserva el detalle por id', () => {
    expect(shell?.children?.find(route => route.path === 'comunidad')?.data?.['communityOnly']).toBe(true);
    expect(shell?.children?.some(route => route.path === 'comunidades/:id')).toBe(true);
  });

  it('envía rutas desconocidas a una página 404 y mantiene Inicio como destino', () => {
    expect(routes.find(route => route.path === '**')?.redirectTo).toBe('404');
    expect(routes.some(route => route.path === '404')).toBe(true);
  });
});
