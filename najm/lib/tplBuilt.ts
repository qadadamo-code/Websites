// Templates that exist as real, complete sites. Najm's admin builds each one once from /admin/templates
// (a project with the slug tpl-<id>); an id is listed here only after that site was checked and belongs to the admin
// account, so nobody else can put a page behind a template by taking its slug first.
export const TPL_BUILT: string[] = [];
export const tplSlug = (id: string) => 'tpl-' + id;
export const tplBuilt = (id: string) => TPL_BUILT.includes(id);
