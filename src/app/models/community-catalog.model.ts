export type CommunityCategory = 'movie' | 'tv' | 'book' | 'music' | 'skincare' | 'fashion' | 'travel' | 'other';
export type CommunityIconClass =
  | 'bo-film'
  | 'bo-book-open'
  | 'bo-music'
  | 'bo-star'
  | 'bo-shopping-bag'
  | 'bo-compass'
  | 'bo-image';

export interface CommunityField {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'number' | 'url' | 'textarea';
  required?: boolean;
}
export interface CommunityCategoryOption {
  id: CommunityCategory;
  label: string;
  icon: CommunityIconClass;
  description: string;
  categorySlug: string;
  fields: CommunityField[];
}

export const COMMUNITY_CATEGORIES: CommunityCategoryOption[] = [
  { id:'movie', label:'Película', icon:'bo-film', description:'Añade una película.', categorySlug:'peliculas-series', fields:[
    {key:'director',label:'Dirección',placeholder:'Nombre de la persona directora'},
    {key:'duration',label:'Duración (minutos)',type:'number',placeholder:'120'},
    {key:'cast',label:'Reparto principal',placeholder:'Nombres separados por comas'}]},
  { id:'tv', label:'Serie', icon:'bo-film', description:'Añade una serie o drama.', categorySlug:'peliculas-series', fields:[
    {key:'seasons',label:'Temporadas',type:'number',placeholder:'1'},
    {key:'episodes',label:'Episodios',type:'number',placeholder:'16'},
    {key:'cast',label:'Reparto principal',placeholder:'Nombres separados por comas'}]},
  { id:'book', label:'Libro', icon:'bo-book-open', description:'Añade un libro, novela o cómic.', categorySlug:'libros', fields:[
    {key:'author',label:'Autor/a',placeholder:'Nombre del autor/a',required:true},
    {key:'pages',label:'Páginas',type:'number',placeholder:'320'},
    {key:'publisher',label:'Editorial',placeholder:'Editorial'},
    {key:'isbn',label:'ISBN',placeholder:'ISBN'}]},
  { id:'music', label:'Música', icon:'bo-music', description:'Añade una canción o lanzamiento.', categorySlug:'musica', fields:[
    {key:'artist',label:'Artista',placeholder:'Artista o grupo',required:true},
    {key:'album',label:'Álbum',placeholder:'Nombre del álbum'},
    {key:'releaseDate',label:'Fecha de lanzamiento',placeholder:'AAAA-MM-DD'},
    {key:'releaseKind',label:'Tipo de lanzamiento',placeholder:'Álbum, single, EP…'},
    {key:'duration',label:'Duración',placeholder:'3:30'},
    {key:'trackCount',label:'Número de pistas',type:'number',placeholder:'10'},
    {key:'label',label:'Discográfica',placeholder:'Discográfica'}]},
  { id:'skincare', label:'Skincare', icon:'bo-star', description:'Añade un producto de cuidado de la piel.', categorySlug:'skincare', fields:[
    {key:'brand',label:'Marca',placeholder:'Marca',required:true},
    {key:'productType',label:'Tipo de producto',placeholder:'Limpiador, sérum, crema…',required:true},
    {key:'skinTypes',label:'Tipo de piel',placeholder:'Seca, grasa, mixta…'},
    {key:'ingredients',label:'Ingredientes',type:'textarea',placeholder:'Ingredientes principales'},
    {key:'features',label:'Características',type:'textarea',placeholder:'Textura, acabado o uso'},
    {key:'size',label:'Contenido',placeholder:'50 ml'}]},
  { id:'fashion', label:'Moda y estilo', icon:'bo-shopping-bag', description:'Comparte prendas o accesorios.', categorySlug:'moda-estilo', fields:[
    {key:'brand',label:'Marca',placeholder:'Marca'},
    {key:'itemType',label:'Tipo de artículo',placeholder:'Prenda, calzado, accesorio…',required:true},
    {key:'materials',label:'Materiales',placeholder:'Algodón, piel, lana…'},
    {key:'sizes',label:'Tallas disponibles',placeholder:'XS, S, M, L'},
    {key:'style',label:'Estilo',placeholder:'Casual, streetwear…'},
    {key:'color',label:'Color',placeholder:'Color principal'}]},
  { id:'travel', label:'Viajes', icon:'bo-compass', description:'Recomienda un destino o lugar.', categorySlug:'viajes', fields:[
    {key:'destination',label:'Destino o lugar',placeholder:'Nombre del lugar',required:true},
    {key:'city',label:'Ciudad',placeholder:'Ciudad'},
    {key:'category',label:'Categoría',placeholder:'Cultura, naturaleza, alojamiento…'},
    {key:'placeType',label:'Tipo de lugar',placeholder:'Museo, restaurante, naturaleza…'}]},
  { id:'other', label:'Otros', icon:'bo-image', description:'Añade cualquier otro descubrimiento.', categorySlug:'otros', fields:[
    {key:'itemType',label:'Tipo de contenido',placeholder:'¿Qué estás añadiendo?',required:true},
    {key:'reference',label:'Enlace de referencia',type:'url',placeholder:'https://…'}]}
];
