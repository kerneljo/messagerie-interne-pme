<?php

namespace App\Policies;

use App\Models\Conversation;
use App\Models\Utilisateur;

class ConversationPolicy
{
    /** Lire une conversation : reserve aux participants. */
    public function view(Utilisateur $u, Conversation $c): bool
    {
        // Un canal public peut être vu par n'importe qui (pour l'aperçu ou la découverte)
        if ($c->type === 'CANAL' && $c->est_canal_public) {
            return true;
        }

        return $c->aParticipant((int) $u->matricule);
    }

    /** 
     * Écrire : 
     * - CANAL : Seuls les ADMIN peuvent écrire.
     * - DIFFUSION : Seul le créateur peut écrire.
     * - GROUPE / DIRECT : Les participants peuvent écrire.
     */
    public function ecrire(Utilisateur $u, Conversation $c): bool
    {
        // 1. Si c'est un CANAL, on vérifie si l'utilisateur est ADMIN
        if ($c->type === 'CANAL') {
            return $this->estAdmin($u, $c);
        }

        // 2. Pour tout le reste, il faut être participant
        if (! $c->aParticipant((int) $u->matricule)) {
            return false;
        }

        // 3. Cas spécifique de la DIFFUSION
        return $c->type !== 'DIFFUSION' || (int) $c->matricule_createur === (int) $u->matricule;
    }

    /** 
     * Ajouter / retirer des participants : 
     * - Créateur d'un GROUPE ou d'une DIFFUSION.
     * - Un ADMIN pour un CANAL.
     */
    public function gererParticipants(Utilisateur $u, Conversation $c): bool
    {
        if ($c->type === 'CANAL') {
            return $this->estAdmin($u, $c);
        }

        return $c->type !== 'DIRECT' && (int) $c->matricule_createur === (int) $u->matricule;
    }

    /**
     * Méthode utilitaire pour vérifier si un utilisateur est admin d'un canal.
     * (Utilise la colonne "role" de la table pivot "participant")
     */
    private function estAdmin(Utilisateur $u, Conversation $c): bool
    {
        return $c->participants()
            ->where('participant.matricule', $u->matricule)
            ->where('role', 'ADMIN') // ⚠️ Majuscule selon ta BDD
            ->exists();
    }
}