<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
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
            // ✅ Utilise le vrai nom de la colonne (photo_profil) + alias (photo_url)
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
                    'photo_url' => $p->photo_url, // ← ✅ grâce à l'alias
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
            'description_canal' => ['nullable', 'string', 'max:500'],
            'emoji_canal' => ['nullable', 'string', 'max:10'],
            'est_canal_public' => ['boolean'],
        ]);

        $slug = Str::slug($data['titre']);
        $slug = $this->slugUnique($slug);

        $canal = DB::transaction(function () use ($u, $data, $slug) {
            $c = Conversation::create([
                'type' => 'CANAL',
                'titre' => $data['titre'],
                'identifiant_canal' => $slug,
                'description_canal' => $data['description_canal'] ?? null,
                'emoji_canal' => $data['emoji_canal'] ?? '#',
                'est_canal_public' => $data['est_canal_public'] ?? true,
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

        if ($conversation->matricule_createur === $u->matricule) {
            return response()->json([
                'message' => 'Vous ne pouvez pas quitter un canal dont vous êtes le créateur.',
            ], 422);
        }

        $conversation->participants()->detach($u->matricule);

        Audit::log('CANAL_QUITTER', $u->matricule, "canal #{$conversation->identifiant_canal}");

        return response()->json(['message' => 'Canal quitté.']);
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