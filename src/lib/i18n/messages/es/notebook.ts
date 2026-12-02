import type { Messages } from "../en";

const notebook: Messages["notebook"] = {
  title: "Cuaderno",
  newNote: "Nueva nota",
  searchPlaceholder: "Buscar notas…",
  untitled: "Sin título",
  loading: "Cargando notas…",
  empty: "Aún no hay notas. Crea la primera.",
  noResults: "No se encontraron notas.",
  noSelection: "Selecciona una nota o crea una nueva.",
  titlePlaceholder: "Título de la nota",
  editorPlaceholder: "Empieza a escribir… Usa [[Nombre de la nota]] para enlazar otra nota.",
  saving: "Guardando…",
  saved: "Guardado",
  saveError: "No se pudo guardar. Lo intentaremos en la próxima edición.",
  lastEdited: "Editado {time} por {email}",
  closeNote: "Cerrar nota",
  delete: "Eliminar nota",
  deleteConfirm: {
    title: "¿Eliminar nota?",
    description: "\"{title}\" se eliminará permanentemente. Los enlaces a ella dejarán de funcionar.",
  },
  backlinks: "Menciones enlazadas",
  noBacklinks: "Ninguna otra nota enlaza aquí.",
  linksUpdated: "Enlaces actualizados en {count} nota(s).",
  openList: "Notas",
  api: {
    invalidBody: "Cuerpo de la solicitud no válido.",
    titleRequired: "Ingresa un título para la nota.",
    titleInvalid: "El título no puede contener [ ] | # ^ \\ /",
    titleTooLong: "El título es demasiado largo.",
    titleTaken: "Ya existe una nota con este título.",
    contentTooLong: "La nota es demasiado larga.",
  },
};

export default notebook;
