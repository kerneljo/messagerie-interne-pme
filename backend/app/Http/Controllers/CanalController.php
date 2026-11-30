<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Notification;
use App\Support\Audit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CanalController extends Controller
{
    /**
     * Liste complète des canaux publics (page /canaux).
     */
    public function index(Request $request)
    {
        $u = $request->user();

        $canaux = Conversation::where('type', 'CANAL')
            ->where('est_canal_public', true)
            ->withCount('participants')
            ->when($request->q, fn ($q, $v) => $q->where('titre', 'like', "%{$v}%"))
            ->orderBy('titre')
            ->get()
            ->map(fn ($c) => [
                'reference_conversation' => $c->reference_conversation,
                'titre' => $c->titre,
                'identifiant_canal' => $c->identifiant_canal,
                'description_canal' => $c->description_canal,
                'emoji_canal' => $c->emoji_canal ?? '#',
                'nb_membres' => $c->participants_count,
                'je_suis_membre' => $c->participants()
                    ->where('utilisateur.matricule', $u->matricule)
                    ->exists(),
                'role' => $c->participants()
                    ->where('utilisateur.matricule', $u->matricule)
                    ->first()?->pivot?->role, // ✅ Renvoie 'ADMIN' ou 'MEMBRE' ou null
            ]);

        return response()->json(['canaux' => $canaux]);
    }

    /**
     * Les 5 canaux les plus récents auxquels l'utilisateur appartient.
     * Utilisé par la sidebar (section "Canaux") ET par la page de conversation.
     */
    public function mesCanaux(Request $request)
    {
        $u = $request->user();

        $canaux = Conversation::where('type', 'CANAL')
            ->whereHas('participants', fn ($q) =>
                $q->where('utilisateur.matricule', $u->matricule)
            )
            ->with(['participants' => fn ($q) => $q->select(
                'utilisateur.matricule',
                'utilisateur.prenom',
                'utilisateur.nom',
                'utilisateur.photo_profil as photo_url'
            )])
            ->withCount('participants')
            ->orderByDesc('date_derniere_activite')
            ->orderByDesc('date_creation')
            ->limit(5)
            ->get()
            ->map(fn ($c) => [
                'reference_conversation' => $c->reference_conversation,
                'titre' => $c->titre,
                'identifiant_canal' => $c->identifiant_canal,
                'description_canal' => $c->description_canal,
                'emoji_canal' => $c->emoji_canal ?? '#',
                'nb_membres' => $c->participants_count,
                'non_lus' => 0,
                'participants' => $c->participants->map(fn ($p) => [
                    'matricule' => $p->matricule,
                    'prenom' => $p->prenom,
                    'nom' => $p->nom,
                    'photo_url' => $p->photo_url,
                    'role' => $p->pivot->role ?? 'MEMBRE', // ✅ Ajout du rôle pour l'UI
                ]),
                'date_derniere_activite' => $c->date_derniere_activite?->toIso8601String(),
            ]);

        return response()->json(['canaux' => $canaux]);
    }

    /**
     * Création d'un canal.
     */
    public function store(Request $request)
    {
        $u = $request->user();

        $data = $request->validate([
            'titre' => ['required', 'string', 'max:100'],
            'description_canal' => ['required', 'string', 'max:500'], // ✅ R9 : Description obligatoire
            'emoji_canal' => ['nullable', 'string', 'max:10'],
        ]);

        $slug = Str::slug($data['titre']);
        $slug = $this->slugUnique($slug);

        $canal = DB::transaction(function () use ($u, $data, $slug) {
            $c = Conversation::create([
                'type' => 'CANAL',
                'titre' => $data['titre'],
                'identifiant_canal' => $slug,
                'description_canal' => $data['description_canal'],
                'emoji_canal' => $data['emoji_canal'] ?? '#',
                'est_canal_public' => true, // ✅ R2 : Forcé à true côté serveur
                'matricule_createur' => $u->matricule,
                'date_creation' => now(),
            ]);

            $c->participants()->attach($u->matricule, [
                'role' => 'ADMIN',
                'date_ajout' => now(),
            ]);

            return $c;
        });

        Audit::log('CANAL_CREATION', $u->matricule, "canal #{$canal->identifiant_canal}");

        return response()->json($canal, 201);
    }

    /**
     * Rejoindre un canal public.
     */
    public function rejoindre(Request $request, Conversation $conversation)
    {
        abort_unless($conversation->type === 'CANAL', 404);
        abort_unless($conversation->est_canal_public, 403, 'Ce canal est privé.');

        $u = $request->user();

        if (!$conversation->participants->contains('matricule', $u->matricule)) {
            $conversation->participants()->attach($u->matricule, [
                'role' => 'MEMBRE',
                'date_ajout' => now(),
            ]);

            Audit::log('CANAL_REJOINDRE', $u->matricule, "canal #{$conversation->identifiant_canal}");

            // Optionnel : Notifier les admins du canal de l'arrivée d'un nouveau membre
            $admins = $conversation->participants()->wherePivot('role', 'ADMIN')->get();
            foreach ($admins as $admin) {
                Notification::create([
                    'matricule_destinataire' => $admin->matricule,
                    'type' => 'canal',
                    'reference_conversation' => $conversation->reference_conversation,
                    'extrait' => Str::limit("{$u->prenom} {$u->nom} a rejoint le canal #{$conversation->identifiant_canal}.", 250),
                    'est_lue' => false,
                    'date_creation' => now(),
                ]);
            }
        }

        return response()->json(['message' => 'Canal rejoint.']);
    }

    /**
     * Quitter un canal.
     */
    public function quitter(Request $request, Conversation $conversation)
    {
        abort_unless($conversation->type === 'CANAL', 404);

        $u = $request->user();

        // Vérifier que l'utilisateur est bien membre
        $participant = $conversation->participants()->where('participant.matricule', $u->matricule)->first();
        if (!$participant) {
            return response()->json(['message' => 'Vous n\'êtes pas membre de ce canal.'], 404);
        }

        // ✅ R7 : Un admin ne peut pas quitter s'il est le seul admin
        if ($participant->pivot->role === 'ADMIN') {
            $nbAdmins = $conversation->participants()->wherePivot('role', 'ADMIN')->count();
            if ($nbAdmins <= 1) {
                return response()->json([
                    'message' => 'Vous êtes le seul administrateur. Nommez un autre admin avant de quitter.',
                ], 422);
            }
        }

        // Si c'est le créateur, on peut aussi empêcher (optionnel)
        if ($conversation->matricule_createur === $u->matricule) {
            return response()->json([
                'message' => 'Le créateur du canal ne peut pas quitter. Vous pouvez le supprimer ou transférer la propriété.',
            ], 422);
        }

        $conversation->participants()->detach($u->matricule);

        Audit::log('CANAL_QUITTER', $u->matricule, "canal #{$conversation->identifiant_canal}");

        return response()->json(['message' => 'Canal quitté.']);
    }

    /**
     * Nommer un admin (promotion).
     */
    public function nommerAdmin(Request $request, Conversation $conversation)
    {
        abort_unless($conversation->type === 'CANAL', 404);
        $u = $request->user();

        // Seul un admin peut nommer un admin
        $estAdmin = $conversation->participants()
            ->where('participant.matricule', $u->matricule)
            ->wherePivot('role', 'ADMIN')
            ->exists();

        if (!$estAdmin) {
            return response()->json(['message' => 'Seul un administrateur peut nommer un autre admin.'], 403);
        }

        $data = $request->validate([
            'matricule' => ['required', 'integer', 'exists:utilisateur,matricule'],
        ]);

        $conversation->participants()->updateExistingPivot($data['matricule'], [
            'role' => 'ADMIN',
        ]);

        // Notification pour le nouveau admin
        Notification::create([
            'matricule_destinataire' => $data['matricule'],
            'type' => 'canal',
            'reference_conversation' => $conversation->reference_conversation,
            'extrait' => Str::limit("Vous êtes maintenant administrateur du canal #{$conversation->identifiant_canal}.", 250),
            'est_lue' => false,
            'date_creation' => now(),
        ]);

        Audit::log('CANAL_NOMMER_ADMIN', $u->matricule, "utilisateur #{$data['matricule']} dans canal #{$conversation->identifiant_canal}");

        return response()->json(['message' => 'Admin nommé.']);
    }

    /**
     * Supprimer un canal (admin uniquement).
     */
    public function destroy(Request $request, Conversation $conversation)
    {
        abort_unless($conversation->type === 'CANAL', 404);
        $u = $request->user();

        $estAdmin = $conversation->participants()
            ->where('participant.matricule', $u->matricule)
            ->wherePivot('role', 'ADMIN')
            ->exists();

        if (!$estAdmin) {
            return response()->json(['message' => 'Seul un administrateur peut supprimer ce canal.'], 403);
        }

        DB::transaction(function () use ($conversation) {
            $conversation->participants()->detach();
            $conversation->delete();
        });

        Audit::log('CANAL_SUPPRIMER', $u->matricule, "canal #{$conversation->identifiant_canal}");

        return response()->json(['message' => 'Canal supprimé.']);
    }

    /**
     * Génère un slug unique : general, general-1, general-2, ...
     */
    private function slugUnique(string $base): string
    {
        $slug = $base;
        $i = 1;
        while (Conversation::where('identifiant_canal', $slug)->exists()) {
            $slug = "{$base}-{$i}";
            $i++;
        }
        return $slug;
    }
}
