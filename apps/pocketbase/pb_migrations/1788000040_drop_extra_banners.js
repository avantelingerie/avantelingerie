/// <reference path="../pb_data/types.d.ts" />
// Drop da Avante — Banners adicionais (banner_2, banner_3) em drop_showcase_settings

migrate((app) => {
  let col;
  try {
    col = app.findCollectionByNameOrId("drop_showcase_settings");
  } catch {
    return;
  }

  const hasField = (name) => !!col.fields.getByName(name);
  let changed = false;

  for (const name of ["banner_2", "banner_3"]) {
    if (!hasField(name)) {
      col.fields.add(new Field({
        type: "file",
        name,
        maxSelect: 1,
        maxSize: 5242880,
        required: false,
        protected: false,
        mimeTypes: ["image/png", "image/jpeg", "image/webp"],
        thumbs: [],
      }));
      changed = true;
    }
  }

  if (changed) app.save(col);
}, (app) => {
  let col;
  try {
    col = app.findCollectionByNameOrId("drop_showcase_settings");
  } catch {
    return;
  }
  let changed = false;
  for (const name of ["banner_2", "banner_3"]) {
    const f = col.fields.getByName(name);
    if (f) {
      col.fields.removeByName(name);
      changed = true;
    }
  }
  if (changed) app.save(col);
});
