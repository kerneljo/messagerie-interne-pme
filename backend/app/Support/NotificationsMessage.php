<?php

namespace App\Support;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\Notification;
use App\Models\Utilisateur;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Décide qui notifier quand un message est envoyé ou modifié.
 *
 * Règles :
 *  - une seule notification par personne et par message, la plus importante gagne :
 *      mention  >  réponse à mon message  >  message de la conversation
 *  - l'expéditeur n'est jamais notifié ; seuls les participants le sont
 *  - les mentions et réponses restent individuelles (type "mention")
 *  - les autres messages sont REGROUPÉS : tant qu'une notification de cette
 *    conversation n'est pas lue, on la met à jour ("3 nouveaux messages dans #général")
 *    au lieu d'en créer une nouvelle
 *  - types stockés : mention, message (direct / diffusion), groupe, canal
 *
 * @param \App\Models\Utilisateur $acteur l'utilisateur qui écrit
 */
class NotificationsMessage
{
    private const RE_MENTION = '/@\[id:(\d+)\]/';

    /* ============================================================
       Envoi d'un message
       ============================================================ */

    public static function envoyer(Message $message, Conversation $conversation, $acteur): void
    {
        $destinataires = self::destinataires($conversation, $acteur);
        if ($destinataires->isEmpty()) {
            return;
        }

        $contenu = (string) $message->contenu;
        $plan = self::planifier($message, $conversation, $destinataires, $contenu);

        $auteur = trim($acteur->prenom . ' ' . $acteur->nom);
        $nomConv = self::nomConversation($conversation);
        $contexte = $conversation->type === 'DIRECT' ? '' : " dans {$nomConv}";
        $apercu = $contenu !== '' ? Str::limit(self::lisible($contenu), 100) : 'une pièce jointe';

        foreach ($plan as $matricule => $genre) {
            if ($genre === 'mention') {
                self::notifier($matricule, 'mention', $message, $conversation,
                    "{$auteur} vous a mentionné{$contexte} : « {$apercu} »");
            } elseif ($genre === 'reponse') {
                self::notifier($matricule, 'mention', $message, $conversation,
                    "{$auteur} a répondu à votre message{$contexte} : « {$apercu} »");
            } else {
                self::regrouper($conversation, $message, $matricule, $genre, $auteur, $apercu, $nomConv);
            }
        }
    }

    /* ============================================================
       Modification d'un message : notifier les NOUVELLES mentions
       ============================================================ */

    public static function mentionsAjoutees(Message $message, ?string $ancienContenu, $acteur): void
    {
        $nouveaux = array_diff(
            self::idsMentionnes((string) $message->contenu),
            self::idsMentionnes((string) $ancienContenu),
        );
        if (empty($nouveaux)) {
            return;
        }

        $conversation = Conversation::findOrFail($message->reference_conversation);
        $destinataires = self::destinataires($conversation, $acteur);

        $auteur = trim($acteur->prenom . ' ' . $acteur->nom);
        $contexte = $conversation->type === 'DIRECT' ? '' : ' dans ' . self::nomConversation($conversation);
        $apercu = Str::limit(self::lisible((string) $message->contenu), 100);

        foreach ($nouveaux as $matricule) {
            if (! $destinataires->has($matricule)) {
                continue;
            }

            $dejaNotifie = Notification::where('matricule_destinataire', $matricule)
                ->where('reference_message', $message->reference_message)
                ->exists();
            if ($dejaNotifie) {
                continue;
            }

            self::notifier($matricule, 'mention', $message, $conversation,
                "{$auteur} vous a mentionné{$contexte} : « {$apercu} »");
        }
    }

    /* ============================================================
       Utilitaires
       ============================================================ */

    /** Remplace @[id:4] par @Prénom (pour tout affichage en texte brut). */
    public static function lisible(?string $texte): string
    {
        if (! $texte) {
            return '';
        }
        $ids = self::idsMentionnes($texte);
        if (empty($ids)) {
            return $texte;
        }

        $noms = Utilisateur::whereIn('matricule', $ids)->get()->keyBy(fn ($u) => (int) $u->matricule);

        return preg_replace_callback(self::RE_MENTION, function ($m) use ($noms) {
            $u = $noms->get((int) $m[1]);

            return $u ? '@' . $u->prenom : '@Utilisateur ' . $m[1];
        }, $texte) ?? $texte;
    }

    public static function idsMentionnes(?string $texte): array
    {
        if (! $texte || ! preg_match_all(self::RE_MENTION, $texte, $m)) {
            return [];
        }

        return array_values(array_unique(array_map('intval', $m[1])));
    }

    private static function destinataires(Conversation $conversation, $acteur): Collection
    {
        return $conversation->participants()
            ->where('participant.matricule', '!=', $acteur->matricule)
            ->get()
            ->keyBy(fn ($p) => (int) $p->matricule);
    }

    /** matricule => genre (mention | reponse | message | groupe | canal) */
    private static function planifier(Message $message, Conversation $conversation, Collection $destinataires, string $contenu): array
    {
        $genreDeBase = match ($conversation->type) {
            'GROUPE' => 'groupe',
            'CANAL' => 'canal',
            default => 'message', // DIRECT, DIFFUSION
        };

        $plan = $destinataires->map(fn () => $genreDeBase)->all();

        $auteurParent = $message->parent?->matricule_expediteur;
        if ($auteurParent !== null && isset($plan[(int) $auteurParent])) {
            $plan[(int) $auteurParent] = 'reponse';
        }

        foreach (self::idsMentionnes($contenu) as $id) {
            if (isset($plan[$id])) {
                $plan[$id] = 'mention';
            }
        }

        return $plan;
    }

    private static function nomConversation(Conversation $conversation): string
    {
        return $conversation->type === 'CANAL'
            ? '#' . ($conversation->identifiant_canal ?? $conversation->titre)
            : (string) $conversation->titre;
    }

    private static function notifier(int $matricule, string $type, Message $message, Conversation $conversation, string $extrait): void
    {
        Notifier::creer([
            'matricule_destinataire' => $matricule,
            'type' => $type,
            'reference_message' => $message->reference_message,
            'reference_conversation' => $conversation->reference_conversation,
            'extrait' => Str::limit($extrait, 250),
            'est_lue' => false,
            'date_creation' => now(),
        ]);
    }

    /**
     * Messages "ordinaires" : on met à jour la notification non lue existante
     * de cette conversation plutôt que d'en créer une par message.
     */
    private static function regrouper(Conversation $conversation, Message $message, int $matricule, string $type, string $auteur, string $apercu, string $nomConv): void
    {
        $existante = Notification::where('matricule_destinataire', $matricule)
            ->where('reference_conversation', $conversation->reference_conversation)
            ->where('type', $type)
            ->where('est_lue', false)
            ->orderByDesc('date_creation')
            ->first();

        if (! $existante) {
            $extrait = $conversation->type === 'DIRECT'
                ? "{$auteur} : « {$apercu} »"
                : "{$auteur} dans {$nomConv} : « {$apercu} »";

            self::notifier($matricule, $type, $message, $conversation, $extrait);

            return;
        }

        // Nombre réel de messages non lus de cette personne dans la conversation
        $nb = $conversation->messages()
            ->where('matricule_expediteur', '<>', $matricule)
            ->whereDoesntHave('lecteurs', fn ($q) => $q->where('lecture_message.matricule', $matricule))
            ->count();

        $extrait = $conversation->type === 'DIRECT'
            ? "{$nb} nouveaux messages de {$auteur}"
            : "{$nb} nouveaux messages dans {$nomConv}";

        Notifier::mettreAJour($existante, [
            'extrait' => Str::limit($extrait, 250),
            'reference_message' => $message->reference_message,
            'date_creation' => now(),
        ]);
    }
}
