<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('conversation', function (Blueprint $table) {
            $table->id('reference_conversation');
            $table->string('titre', 150)->nullable();
            $table->string('identifiant_canal', 100)->nullable()->unique();
            $table->string('description_canal', 500)->nullable();
            $table->string('emoji_canal', 10)->default('#');
            $table->string('photo_url', 500)->nullable();
            $table->string('type', 20)->default('DIRECT');
            $table->boolean('est_canal_public')->default(false);
            $table->timestamp('date_creation')->useCurrent();
            $table->timestamp('date_derniere_activite')->nullable();

            $table->foreignId('matricule_createur')->constrained('utilisateur', 'matricule');
            $table->index(['type', 'est_canal_public'], 'idx_conversation_canal');
        });

        DB::statement("ALTER TABLE conversation ADD CONSTRAINT conversation_type_check
        CHECK (type IN ('DIRECT', 'GROUPE', 'DIFFUSION', 'CANAL'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('conversation');
    }
};
