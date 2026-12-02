import type { Messages } from "../en";

const notebook: Messages["notebook"] = {
  title: "Carnet",
  newNote: "Nouvelle note",
  searchPlaceholder: "Rechercher des notes…",
  untitled: "Sans titre",
  loading: "Chargement des notes…",
  empty: "Aucune note pour l'instant. Créez la première.",
  noResults: "Aucune note trouvée.",
  noSelection: "Sélectionnez une note ou créez-en une nouvelle.",
  titlePlaceholder: "Titre de la note",
  editorPlaceholder: "Commencez à écrire… Utilisez [[Nom de la note]] pour lier une autre note.",
  saving: "Enregistrement…",
  saved: "Enregistré",
  saveError: "Impossible d'enregistrer. Nouvel essai à la prochaine modification.",
  lastEdited: "Modifié {time} par {email}",
  closeNote: "Fermer la note",
  delete: "Supprimer la note",
  deleteConfirm: {
    title: "Supprimer la note ?",
    description: "« {title} » sera supprimée définitivement. Les liens vers elle ne fonctionneront plus.",
  },
  backlinks: "Mentions liées",
  noBacklinks: "Aucune autre note ne pointe ici.",
  linksUpdated: "Liens mis à jour dans {count} note(s).",
  openList: "Notes",
  api: {
    invalidBody: "Corps de requête invalide.",
    titleRequired: "Saisissez un titre pour la note.",
    titleInvalid: "Le titre ne peut pas contenir [ ] | # ^ \\ /",
    titleTooLong: "Le titre est trop long.",
    titleTaken: "Une note avec ce titre existe déjà.",
    contentTooLong: "La note est trop longue.",
  },
};

export default notebook;
