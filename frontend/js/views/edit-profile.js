/**
 * @fileoverview Vue d'édition du profil utilisateur.
 * Permet de modifier le nom d'utilisateur, le nom complet, la bio
 * et la photo de profil (via URL ou fichier local).
 */

import { getCurrentUser, updateProfile, DEFAULT_AVATAR } from '../api.js';
import {showToast} from '../toast.js';
import {
  FILTRES, chargerImage, dessinerFiltre, creerVignette,
} from '../filters.js';
import {analyserImage} from '../moderation-adaptateur.js';

/**
 * Rend le squelette HTML de la vue Edit Profile.
 * @return {string} HTML de la vue.
 */
export function render() {
  return `
    <div class="edit-profile-page">
      <div class="edit-profile-card">
        <h1>Modifier le profil</h1>

        <form id="edit-profile-form" class="edit-profile-form">
          <div class="form-group">
            <label for="input-username">Nom d'utilisateur</label>
            <input type="text" id="input-username" placeholder="Votre nom d'utilisateur" required>
          </div>

          <div class="form-group">
            <label for="input-name">Nom complet</label>
            <input type="text" id="input-name" placeholder="Votre nom et prénom">
          </div>

          <div class="form-group">
            <label for="input-bio">Biographie</label>
            <textarea id="input-bio" rows="3" placeholder="Décrivez-vous en quelques mots..."></textarea>
          </div>

          <div class="form-group">
            <label for="input-gender">Genre</label>
            <select id="input-gender">
              <option value="">Non précisé</option>
              <option value="female">Femme</option>
              <option value="male">Homme</option>
              <option value="other">Autre</option>
            </select>
            <label class="gender-visibility">
              <input type="checkbox" id="input-show-gender">
              <span>Afficher mon genre sur mon profil (sinon il reste privé)</span>
            </label>
          </div>

          <div class="form-group">
            <label for="input-avatar">Photo de profil (URL, facultative)</label>
            <input type="url" id="input-avatar" placeholder="https://example.com/photo.jpg">
            <span class="form-hint">Les images importées sont redimensionnées en 512 px.</span>
          </div>

          <div class="form-group">
            <label>Ou depuis votre ordinateur</label>
            <div class="avatar-file-row">
              <button type="button" class="btn-file-upload" id="btn-avatar-file">📁 Choisir un fichier</button>
              <input type="file" id="input-avatar-file" accept="image/png, image/jpeg, image/webp, image/gif" hidden>
              <span id="avatar-file-name" class="avatar-file-name"></span>
            </div>
          </div>

          <div class="form-group" id="avatar-filters" hidden>
            <label>Filtre de la photo</label>
            <div class="filter-strip" id="avatar-filter-strip"></div>
            <span class="field-hint">
              Le filtre est appliqué à la photo de profil enregistrée.
            </span>
          </div>

          <div class="form-group">
            <div class="avatar-preview-section">
              <label>Aperçu :</label>
              <img id="avatar-preview" src="" alt="Aperçu de la photo de profil" class="avatar-preview">
            </div>
          </div>

          <p id="edit-error" class="edit-error" hidden></p>

          <div class="edit-profile-buttons">
            <button type="submit" class="btn-save">Enregistrer les modifications</button>
            <button type="button" class="btn-cancel" id="btn-cancel">Annuler</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

/**
 * Charge les données de l'utilisateur dans le formulaire.
 */
async function loadUserData() {
  try {
    const user = await getCurrentUser();
    document.getElementById('input-username').value = user.username;
    document.getElementById('input-name').value = user.name || '';
    document.getElementById('input-bio').value = user.bio || '';
    document.getElementById('input-gender').value = user.gender || '';
    document.getElementById('input-show-gender').checked = Boolean(user.showGender);
    // Pas de photo importée : champ vide, l'image par défaut sert d'aperçu.
    const hasPhoto = user.avatar && user.avatar !== DEFAULT_AVATAR;
    document.getElementById('input-avatar').value = hasPhoto ? user.avatar : '';
    document.getElementById('avatar-preview').src = hasPhoto ? user.avatar : DEFAULT_AVATAR;
  } catch (error) {
    console.error('Erreur de chargement du profil:', error);
  }
}

/**
 * Met à jour l'aperçu de la photo de profil.
 * Affiche l'URL fournie ou un placeholder si l'URL est vide/invalide.
 */
function updateAvatarPreview() {
  const avatarUrl = document.getElementById('input-avatar').value.trim();
  const preview = document.getElementById('avatar-preview');

  preview.onerror = function() {
    preview.onerror = null;
    preview.src = DEFAULT_AVATAR;
  };

  preview.src = avatarUrl || DEFAULT_AVATAR;
}

/**
 * Côté maximum de l'avatar enregistré, en pixels.
 * Au-delà, l'image est réduite : un avatar de 4 Mo alourdirait chaque
 * réponse de l'API (le fil transporte l'avatar de chaque auteur).
 * @const {number}
 */
const TAILLE_MAX_AVATAR = 512;

/**
 * Taille maximale acceptée pour un data URL d'avatar (≈ 200 Ko).
 * @const {number}
 */
const TAILLE_MAX_DATA_URL = 300000;

/**
 * Canvas hors écran et pixels d'origine de la photo de profil choisie.
 * Conservés pour pouvoir réappliquer un filtre sans cumul.
 */
let avatarOrigine = null;
let avatarCanvas = null;
let filtreAvatar = 'original';

/**
 * Convertit le canvas courant en data URL et met à jour l'aperçu,
 * le champ caché et l'indication de taille.
 *
 * @param {File} fichier Fichier d'origine (pour le nom affiché).
 * @return {void}
 */
function exporterAvatar(fichier) {
  // JPEG systématique : compact et compatible avec la limite de 200 Ko.
  const dataUrl = avatarCanvas.toDataURL('image/jpeg', 0.85);

  document.getElementById('input-avatar').value = dataUrl;
  document.getElementById('avatar-preview').src = dataUrl;

  const nom = fichier ? fichier.name : 'photo';
  document.getElementById('avatar-file-name').textContent =
    '📄 ' + nom + ' (' + Math.round(dataUrl.length / 1024) + ' Ko' +
    (filtreAvatar === 'original' ? '' : ', filtre ' + filtreAvatar) + ')';
}

/**
 * Construit la bande de vignettes de filtres pour la photo de profil.
 *
 * @param {ImageData} origine Pixels de la photo redimensionnée.
 * @param {File} fichier Fichier d'origine.
 * @return {void}
 */
function afficherFiltresAvatar(origine, fichier) {
  const bande = document.getElementById('avatar-filter-strip');
  bande.innerHTML = '';

  FILTRES.forEach((filtre) => {
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'filter-thumb' +
      (filtre.id === 'original' ? ' active' : '');
    bouton.dataset.filter = filtre.id;
    bouton.title = filtre.label;

    bouton.appendChild(creerVignette(origine, filtre.id));

    const libelle = document.createElement('span');
    libelle.className = 'filter-thumb-label';
    libelle.textContent = filtre.label;
    bouton.appendChild(libelle);

    bouton.addEventListener('click', () => {
      filtreAvatar = filtre.id;
      dessinerFiltre(avatarCanvas, origine, filtre.id);
      exporterAvatar(fichier);
      bande.querySelectorAll('.filter-thumb').forEach((autre) => {
        autre.classList.toggle('active', autre === bouton);
      });
    });

    bande.appendChild(bouton);
  });

  document.getElementById('avatar-filters').hidden = false;
}

/**
 * Masque la bande de filtres et oublie l'image chargée.
 * @return {void}
 */
function masquerFiltresAvatar() {
  const champ = document.getElementById('avatar-filters');
  if (champ) champ.hidden = true;
  const bande = document.getElementById('avatar-filter-strip');
  if (bande) bande.innerHTML = '';
  avatarOrigine = null;
  avatarCanvas = null;
  filtreAvatar = 'original';
}

/**
 * Gère la sélection d'un fichier image local pour l'avatar.
 * L'image est redimensionnée, proposée avec des filtres, puis convertie
 * en data URL qui sera enregistré en base.
 */
function handleAvatarFileSelect() {
  const fileInput = document.getElementById('input-avatar-file');
  const fileNameSpan = document.getElementById('avatar-file-name');

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Veuillez choisir un fichier image (PNG, JPEG, WebP ou GIF).', 'error');
      fileInput.value = '';
      return;
    }

    try {
      fileNameSpan.textContent = '🔍 Analyse de l\u2019image…';

      // Modération : sur la photo de profil, il n'y a pas de modérateur
      // derrière, donc c'est la copie pixellisée qui est envoyée.
      const analyse = await analyserImage(file);
      const fichierAvatar = analyse.censoredFile || file;

      if (analyse.censoredFile) {
        showToast('Contenu repéré : la photo sera enregistrée pixellisée.', 'info');
      }

      const {canvas, imageData} = await chargerImage(fichierAvatar, TAILLE_MAX_AVATAR);

      avatarCanvas = canvas;
      avatarOrigine = imageData;
      filtreAvatar = 'original';

      dessinerFiltre(avatarCanvas, avatarOrigine, 'original');
      exporterAvatar(file);

      if (document.getElementById('input-avatar').value.length > TAILLE_MAX_DATA_URL) {
        showToast('Image trop lourde même après compression. Choisissez-en une autre.', 'error');
        fileInput.value = '';
        masquerFiltresAvatar();
        return;
      }

      afficherFiltresAvatar(avatarOrigine, file);
    } catch (erreur) {
      showToast(erreur.message, 'error');
      fileInput.value = '';
      fileNameSpan.textContent = '';
    }
  });

  document.getElementById('btn-avatar-file').addEventListener('click', () => {
    fileInput.click();
  });
}

/**
 * Gère la soumission du formulaire.
 * @param {Event} event Événement de soumission.
 */
async function handleEditSubmit(event) {
  event.preventDefault();

  const username = document.getElementById('input-username').value.trim();
  const name = document.getElementById('input-name').value.trim();
  const bio = document.getElementById('input-bio').value.trim();
  const avatar = document.getElementById('input-avatar').value.trim();
  const gender = document.getElementById('input-gender').value;
  const showGender = document.getElementById('input-show-gender').checked;
  const errorEl = document.getElementById('edit-error');
  const submitBtn = event.target.querySelector('button[type="submit"]');

  errorEl.hidden = true;
  submitBtn.disabled = true;
  submitBtn.textContent = 'Enregistrement...';

  try {
    if (!username) {
      throw new Error("Le nom d'utilisateur est obligatoire");
    }
    if (username.length > 50) {
      throw new Error("Le nom d'utilisateur ne peut pas dépasser 50 caractères");
    }
    if (!/^[\p{L}\p{N}._-]+$/u.test(username)) {
      throw new Error("Le nom d'utilisateur ne peut contenir que des lettres, " +
        'chiffres, points, tirets et underscores');
    }
    if (bio.length > 500) {
      throw new Error('La biographie ne peut pas dépasser 500 caractères');
    }
    if (avatar && !/^(https?:\/\/[^\s"'<>]+|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(avatar)) {
      throw new Error('La photo de profil doit être une URL http(s) ou une image importée');
    }

    await updateProfile({username, name, bio, avatar, gender, showGender});

    // Redirection vers le profil
    window.location.hash = '#/profile';
  } catch (error) {
    errorEl.textContent = error.message || 'Une erreur est survenue';
    errorEl.hidden = false;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Enregistrer les modifications';
  }
}

/**
 * Monte la vue : installe les event listeners.
 */
export async function mount() {
  await loadUserData();

  document.getElementById('input-avatar').addEventListener('input', (e) => {
    updateAvatarPreview();
    // Saisie manuelle d'une URL : les filtres ne s'appliquent plus.
    if (!e.target.value.startsWith('data:image/')) {
      masquerFiltresAvatar();
    }
  });
  handleAvatarFileSelect();
  document.getElementById('edit-profile-form').addEventListener('submit', handleEditSubmit);
  document.getElementById('btn-cancel').addEventListener('click', () => {
    window.location.hash = '#/profile';
  });
}
