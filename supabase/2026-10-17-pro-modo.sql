-- Modo de la app en la cuenta (Lite o PRO): la web y el teléfono recuerdan el mismo.
-- Opcional: sin estas columnas la app funciona igual y recuerda el modo solo en cada dispositivo
-- (la web pregunta una vez al día y, si la base responde que no existen, sigue sin ellas).
-- Gana lo último que se eligió: ui_mode_at es la hora en milisegundos en que se cambió.
-- profiles ya tiene sus permisos: cada quien escribe solo su fila ("mi perfil" en fantasy.sql).
alter table public.profiles add column if not exists ui_mode text check (ui_mode in ('lite', 'pro'));
alter table public.profiles add column if not exists ui_mode_at bigint;
