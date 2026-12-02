import type { Messages } from "../en";

const notebook: Messages["notebook"] = {
  title: "Caderno",
  newNote: "Nova nota",
  searchPlaceholder: "Buscar notas…",
  untitled: "Sem título",
  loading: "Carregando notas…",
  empty: "Nenhuma nota ainda. Crie a primeira.",
  noResults: "Nenhuma nota encontrada.",
  noSelection: "Selecione uma nota ou crie uma nova.",
  titlePlaceholder: "Título da nota",
  editorPlaceholder: "Comece a escrever… Use [[Nome da nota]] para criar um link para outra nota.",
  saving: "Salvando…",
  saved: "Salvo",
  saveError: "Não foi possível salvar. Tentaremos de novo na próxima edição.",
  lastEdited: "Editado {time} por {email}",
  closeNote: "Fechar nota",
  delete: "Excluir nota",
  deleteConfirm: {
    title: "Excluir nota?",
    description: "\"{title}\" será removida permanentemente. Os links para ela deixarão de funcionar.",
  },
  backlinks: "Mencionada em",
  noBacklinks: "Nenhuma outra nota aponta para esta.",
  linksUpdated: "Links atualizados em {count} nota(s).",
  openList: "Notas",
  api: {
    invalidBody: "Corpo da requisição inválido.",
    titleRequired: "Informe um título para a nota.",
    titleInvalid: "O título não pode conter [ ] | # ^ \\ /",
    titleTooLong: "O título é muito longo.",
    titleTaken: "Já existe uma nota com esse título.",
    contentTooLong: "A nota é muito longa.",
  },
};

export default notebook;
