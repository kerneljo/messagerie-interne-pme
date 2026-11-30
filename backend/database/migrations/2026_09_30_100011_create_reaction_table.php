<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reaction', function (Blueprint $table) {
            $table->id('reference_reaction');
            $table->string('emoji', 10);
            $table->foreignId('reference_message')->constrained('message', 'reference_message')->cascadeOnDelete();
            $table->foreignId('matricule')->constrained('utilisateur', 'matricule')->cascadeOnDelete();
            $table->timestamp('date_reaction')->useCurrent();

            $table->unique(['reference_message', 'matricule', 'emoji']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reaction');
    }
};
