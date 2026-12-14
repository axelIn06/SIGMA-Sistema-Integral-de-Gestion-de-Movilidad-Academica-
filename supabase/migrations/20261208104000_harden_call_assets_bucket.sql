-- Restringe el bucket privado call-assets a formatos seguros de portada y material oficial
-- (imágenes JPG/PNG/WEBP, PDF, Word y Excel) con límite de 10 MiB por archivo.
update storage.buckets
set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
where id = 'call-assets';
