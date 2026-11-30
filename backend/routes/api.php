<?php

use App\Http\Controllers\Admin;
use App\Http\Controllers\AnnuaireController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CanalController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ConversationController;
use App\Http\Controllers\FichierController;
use App\Http\Controllers\MessageController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ParametreController;
use App\Http\Controllers\ProfilController;
use App\Http\Controllers\SessionController;
use App\Http\Controllers\UtilisateurController;
use App\Http\Controllers\PosteController;
use App\Http\Middleware\CompteActif;
use App\Http\Middleware\RoleRequis;
use Illuminate\Support\Facades\Route;

// =========================================================================
// ROUTES PUBLIQUES
// =========================================================================

// Un matricule est toujours numérique : « moi » n'est jamais pris pour un matricule
Route::pattern('matricule', '[0-9]+');

Route::post('/inscription/envoyer-code', [AuthController::class, 'envoyerCode']);
Route::post('/inscription/verifier-code', [AuthController::class, 'verifierCode']);

Route::post('/login', [AuthController::class, 'login']);

Route::get('/fichiers/{fichier}/preview', [FichierController::class, 'preview'])
    ->name('fichiers.preview');
Route::get('/postes', [PosteController::class, 'index']);
Route::get('/roles', fn() => response()->json(App\Models\Role::orderBy('libelle')->get(['code_role', 'libelle'])));
Route::get('/services', fn() => response()->json(App\Models\Service::orderBy('nom_service')->get(['code_service', 'nom_service'])));

// =========================================================================
// ROUTES PROTÉGÉES (Authentification Sanctum)
// =========================================================================
Route::middleware(['auth:sanctum', CompteActif::class])->group(function () {

    // --- Authentification ---
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    // --- Profil ---
    Route::get('/utilisateurs/{utilisateur}/profil', [UtilisateurController::class, 'show']);
    Route::get('/utilisateurs/{matricule}/conversations-communes', [\App\Http\Controllers\ConversationsCommunesController::class, 'index']);
    Route::get('/profil', [ProfilController::class, 'show']);
    Route::post('/profil/photo', [ProfilController::class, 'uploadPhoto']);
    Route::delete('/profil/photo', [ProfilController::class, 'supprimerPhoto']);

    // ══════════════════════════════════════════════════════════════════
    // PARAMÈTRES (Sécurité, Mot de passe, OTP)
    // ══════════════════════════════════════════════════════════════════
    Route::prefix('parametres')->group(function () {
        Route::prefix('mot-de-passe')->group(function () {
            Route::post('/verifier-actuel', [ParametreController::class, 'verifierMotDePasseActuel']);
            Route::post('/demander-otp', [ParametreController::class, 'demanderOtp']);
            Route::post('/valider-otp', [ParametreController::class, 'validerOtp']);
        });
    });

    // --- Appareils connectés (Sessions Sanctum) ---
    Route::get('/profil/sessions', [SessionController::class, 'index']);
    Route::delete('/profil/sessions', [SessionController::class, 'destroyAutres']);
    Route::delete('/profil/sessions/{id}', [SessionController::class, 'destroy'])
        ->whereNumber('id');

    // --- Tableau de bord ---
    Route::get('/dashboard', [DashboardController::class, 'index']);

    // --- Annuaire ---
    Route::get('/annuaire', [AnnuaireController::class, 'index']);
    Route::get('/annuaire/services', [AnnuaireController::class, 'services']);
    Route::get('/annuaire/suggestions', [AnnuaireController::class, 'suggestions']);

    // --- Notifications ---
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/compteur', [NotificationController::class, 'compteur']);
    Route::post('/notifications/tout-lire', [NotificationController::class, 'toutMarquerLues']);
    Route::post('/notifications/{notification}/lire', [NotificationController::class, 'marquerLue']);

    // ============ CANAUX ============
    Route::prefix('canaux')->group(function () {
        Route::get('/mes-canaux', [CanalController::class, 'mesCanaux']); // ✅ AVANT /canaux/{id} pour éviter les conflits
        Route::get('/', [CanalController::class, 'index']);
        Route::post('/', [CanalController::class, 'store']);
        Route::post('/{conversation}/rejoindre', [CanalController::class, 'rejoindre']);
        Route::delete('/{conversation}/quitter', [CanalController::class, 'quitter']);
        Route::post('/{conversation}/nommer-admin', [CanalController::class, 'nommerAdmin']); // ✅ Nouvelle route
        Route::put('/{conversation}', [CanalController::class, 'update']);
        Route::delete('/{conversation}', [CanalController::class, 'destroy']);
    });

    // ============ CONVERSATIONS ============
    Route::get('/conversations', [ConversationController::class, 'index']);
    Route::post('/conversations/creer', [ConversationController::class, 'creer']);
    Route::post('/conversations/ouvrir/{utilisateur}', [ConversationController::class, 'ouvrirDirect']);

    Route::get('/conversations/{conversation}', [ConversationController::class, 'show']);
    Route::patch('/conversations/{conversation}', [ConversationController::class, 'update']);
    Route::delete('/conversations/{conversation}', [ConversationController::class, 'destroy']);

    Route::post('/conversations/{conversation}/participants', [ConversationController::class, 'ajouterParticipant']);
    Route::patch('/conversations/{conversation}/participants/{matricule}', [ConversationController::class, 'promouvoirParticipant'])
        ->whereNumber('matricule');
    Route::delete('/conversations/{conversation}/participants/moi', [ConversationController::class, 'quitterGroupe']);
    Route::delete('/conversations/{conversation}/participants/{matricule}', [ConversationController::class, 'retirerParticipant'])
        ->whereNumber('matricule');

    // ============ MESSAGES ============
    Route::get('/conversations/{conversation}/messages', [MessageController::class, 'index']);
    Route::post('/conversations/{conversation}/messages', [MessageController::class, 'store']);
    Route::post('/conversations/{conversation}/lu', [MessageController::class, 'marquerLus']);
    Route::post('/conversations/{conversation}/typing', [MessageController::class, 'typing']);
    Route::patch('/messages/{message}', [MessageController::class, 'update']);
    Route::post('/messages/{message}/reactions', [App\Http\Controllers\ReactionController::class, 'toggle']);
    Route::delete('/messages/{message}', [MessageController::class, 'destroy']);
    Route::delete('/conversations/{conversation}/moi', [ConversationController::class, 'supprimerPourMoi']);

    // --- Fichiers et documents ---
    Route::get('/fichiers/{fichier}', [FichierController::class, 'telecharger']);
    Route::get('/documents', [App\Http\Controllers\DocumentController::class, 'index']);

    // ============ ADMIN ============
    Route::middleware(RoleRequis::class . ':Administrateur')->prefix('admin')->group(function () {
        Route::apiResource('utilisateurs', Admin\UtilisateurController::class)->only(['index', 'show', 'store', 'update', 'destroy']);
        Route::post('utilisateurs/{utilisateur}/reactiver', [Admin\UtilisateurController::class, 'reactiver']);
        Route::apiResource('services', Admin\ServiceController::class)->except('show');
        Route::get('roles', [Admin\RoleController::class, 'index']);
        Route::apiResource('postes', Admin\PosteController::class)->except('show');
        Route::get('/journal-audit', [Admin\JournalAuditController::class, 'index']);
        Route::post('utilisateurs/{utilisateur}/valider', [Admin\UtilisateurController::class, 'valider']);
        Route::post('utilisateurs/{utilisateur}/refuser', [Admin\UtilisateurController::class, 'refuser']);
    });
});
