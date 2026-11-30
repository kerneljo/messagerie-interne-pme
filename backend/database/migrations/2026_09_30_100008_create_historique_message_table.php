<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('historique_message', function (Blueprint $table) {
            $table->id('reference_historique');
            $table->foreignId('reference_message')->constrained('message', 'reference_message')->cascadeOnDelete();
            $table->text('contenu')->nullable();
            $table->timestamp('date_archivage')->useCurrent();

            $table->index(['reference_message', 'reference_historique']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('historique_message');
    }
};
