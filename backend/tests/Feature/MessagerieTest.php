<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\Service;
use App\Models\Utilisateur;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MessagerieTest extends TestCase
{
    use DatabaseTransactions;

    private Service $service;
    private Role $roleEmploye;
    private Role $roleAdmin;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->withHeader('Accept', 'application/json');

        $this->service = Service::create(['nom_service' => 'Test ' . uniqid()]);
        $this->roleEmploye = Role::firstOrCreate(['libelle' => 'Employe']);
        $this->roleAdmin = Role::firstOrCreate(['libelle' => 'Administrateur']);
    }

    private function utilisateur(string $prenom, bool $admin = false): Utilisateur
    {
        return Utilisateur::create([
            'nom' => 'Test',
            'prenom' => $prenom,
            'email' => strtolower($prenom) . uniqid() . '@test.local',
            'mot_de_passe' => 'MotDePasse123',
            'statut_compte' => 'actif',
            'code_service' => $this->service->code_service,
            'code_role' => ($admin ? $this->roleAdmin : $this->roleEmploye)->code_role,
        ])->refresh();
    }

    private function conversationDirecte(Utilisateur $a, Utilisateur $b): int
    {
        return $this->actingAs($a)
            ->postJson('/api/conversations/creer', ['participants' => [$b->matricule]])
            ->json('conversation.reference_conversation');
    }

    public function test_conversation_directe_creee_puis_reutilisee(): void
    {
        $a = $this->utilisateur('Alice');
        $b = $this->utilisateur('Bob');

        $r1 = $this->actingAs($a)->postJson('/api/conversations/creer', ['participants' => [$b->matricule]]);
        $r1->assertCreated()->assertJsonPath('type', 'DIRECT');

        $r2 = $this->actingAs($b)->postJson('/api/conversations/creer', ['participants' => [$a->matricule]]);
        $r2->assertCreated();

        $this->assertSame(
            $r1->json('conversation.reference_conversation'),
            $r2->json('conversation.reference_conversation')
        );
    }

    public function test_groupe_exige_au_moins_trois_participants(): void
    {
        $a = $this->utilisateur('Alice');
        $b = $this->utilisateur('Bob');

        $this->actingAs($a)->postJson('/api/conversations/creer', [
            'creer_groupe' => true,
            'titre' => 'Equipe',
            'participants' => [$b->matricule],
        ])->assertStatus(422);
    }

    public function test_message_non_lu_puis_marque_lu(): void
    {
        $a = $this->utilisateur('Alice');
        $b = $this->utilisateur('Bob');
        $conv = $this->conversationDirecte($a, $b);

        $this->actingAs($a)->postJson("/api/conversations/$conv/messages", ['contenu' => 'Bonjour'])->assertCreated();

        $liste = $this->actingAs($b)->getJson('/api/conversations')->assertOk();
        $this->assertSame(1, $liste->json('0.non_lus'));

        $this->actingAs($b)->postJson("/api/conversations/$conv/lu")->assertOk()->assertJsonPath('marques', 1);
        $this->assertSame(0, $this->actingAs($b)->getJson('/api/conversations')->json('0.non_lus'));

        $messages = $this->actingAs($a)->getJson("/api/conversations/$conv/messages")->assertOk();
        $this->assertSame(1, $messages->json('messages.0.nb_lecteurs'));
    }

    public function test_un_non_participant_n_a_aucun_acces(): void
    {
        $a = $this->utilisateur('Alice');
        $b = $this->utilisateur('Bob');
        $intrus = $this->utilisateur('Carla');
        $conv = $this->conversationDirecte($a, $b);

        $this->actingAs($intrus)->getJson("/api/conversations/$conv/messages")->assertForbidden();
        $this->actingAs($intrus)->postJson("/api/conversations/$conv/messages", ['contenu' => 'intrus'])->assertForbidden();
    }

    public function test_reponse_a_un_message(): void
    {
        $a = $this->utilisateur('Alice');
        $b = $this->utilisateur('Bob');
        $conv = $this->conversationDirecte($a, $b);

        $parent = $this->actingAs($a)->postJson("/api/conversations/$conv/messages", ['contenu' => 'Question'])
            ->assertCreated()->json('reference_message');

        $this->actingAs($b)->postJson("/api/conversations/$conv/messages", [
            'contenu' => 'Reponse',
            'reference_message_parent' => $parent,
        ])->assertCreated()->assertJsonPath('reponse_a.reference_message', $parent);
    }

    public function test_suppression_logique_reservee_a_l_auteur(): void
    {
        $a = $this->utilisateur('Alice');
        $b = $this->utilisateur('Bob');
        $conv = $this->conversationDirecte($a, $b);

        $msg = $this->actingAs($a)->postJson("/api/conversations/$conv/messages", ['contenu' => 'Secret'])
            ->assertCreated()->json('reference_message');

        $this->actingAs($b)->deleteJson("/api/messages/$msg")->assertForbidden();
        $this->actingAs($a)->deleteJson("/api/messages/$msg")->assertOk();
    }

    public function test_fichier_envoye_et_telechargeable_par_les_participants_seulement(): void
    {
        $a = $this->utilisateur('Alice');
        $b = $this->utilisateur('Bob');
        $intrus = $this->utilisateur('Carla');
        $conv = $this->conversationDirecte($a, $b);

        $fichier = UploadedFile::fake()->create('rapport.pdf', 100, 'application/pdf');
        $res = $this->actingAs($a)->post("/api/conversations/$conv/messages", [
            'contenu' => 'Voici le PDF',
            'fichiers' => [$fichier],
        ])->assertCreated();

        $refFichier = $res->json('fichiers.0.reference_fichier');
        $this->actingAs($intrus)->get("/api/fichiers/$refFichier")->assertForbidden();
        $this->actingAs($b)->get("/api/fichiers/$refFichier")->assertOk();
    }

    public function test_extension_dangereuse_refusee(): void
    {
        $a = $this->utilisateur('Alice');
        $b = $this->utilisateur('Bob');
        $conv = $this->conversationDirecte($a, $b);

        $virus = UploadedFile::fake()->create('malware.exe', 50);
        $this->actingAs($a)->post("/api/conversations/$conv/messages", [
            'fichiers' => [$virus],
        ])->assertStatus(422);
    }

    public function test_administration_reservee_aux_administrateurs(): void
    {
        $employe = $this->utilisateur('Alice');
        $admin = $this->utilisateur('Admin', true);

        $this->actingAs($employe)->getJson('/api/admin/utilisateurs')->assertForbidden();
        $this->actingAs($admin)->getJson('/api/admin/utilisateurs')->assertOk();
    }

    public function test_admin_cree_un_utilisateur_avec_mot_de_passe_hache(): void
    {
        $admin = $this->utilisateur('Admin', true);

        $res = $this->actingAs($admin)->postJson('/api/admin/utilisateurs', [
            'nom' => 'Rakoto',
            'prenom' => 'Jean',
            'email' => 'jean' . uniqid() . '@pme.mg',
            'mot_de_passe' => 'MotDePasse123',
            'code_service' => $this->service->code_service,
            'code_role' => $this->roleEmploye->code_role,
        ])->assertCreated();

        $cree = Utilisateur::find($res->json('matricule'));
        $this->assertNotSame('MotDePasse123', $cree->mot_de_passe);
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('MotDePasse123', $cree->mot_de_passe));
    }

    public function test_l_administrateur_ne_peut_pas_se_desactiver(): void
    {
        $admin = $this->utilisateur('Admin', true);
        $this->actingAs($admin)->patchJson("/api/admin/utilisateurs/{$admin->matricule}", [
            'statut_compte' => 'desactive',
        ])->assertStatus(422);
    }

    public function test_compte_desactive_est_rejete(): void
    {
        $u = $this->utilisateur('Alice');
        $u->update(['statut_compte' => 'desactive']);

        $this->actingAs($u)->getJson('/api/conversations')->assertStatus(403);
    }
}
