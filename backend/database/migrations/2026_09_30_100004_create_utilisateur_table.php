<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('utilisateur', function (Blueprint $table) {
            $table->id('matricule');
            $table->string('nom', 100);
            $table->string('prenom', 100);
            $table->string('email', 150)->unique();
            $table->string('photo_profil', 255)->nullable();
            $table->string('mot_de_passe', 255); // Stocké sous forme hachée (bcrypt)
            $table->string('statut_compte', 20)->default('en_attente');
            $table->timestamp('derniere_connexion')->nullable();
            $table->timestamp('date_creation')->useCurrent();

            $table->foreignId('code_service')->constrained('service', 'code_service');
            $table->foreignId('code_role')->constrained('role', 'code_role');
            $table->foreignId('code_poste')->nullable()->constrained('poste', 'code_poste')->nullOnDelete();
        });

        DB::statement("ALTER TABLE utilisateur ADD CONSTRAINT utilisateur_statut_compte_check CHECK
        (statut_compte IN ('actif', 'en_attente', 'desactive'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('utilisateur');
    }
};
