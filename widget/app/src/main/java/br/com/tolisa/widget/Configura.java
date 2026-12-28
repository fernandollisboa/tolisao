package br.com.tolisa.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import java.util.Locale;

/** A tela que abre ao pôr o widget: pede o código, confere na API e guarda no aparelho. */
public final class Configura extends Activity {
    private int id;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        // o código não sai em print nem na tela de apps recentes
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        setResult(RESULT_CANCELED, resposta());
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }
        // o segundo widget usa o código do primeiro. Quem já está na tela e abriu de novo quer trocar o código
        if (Leitura.gaveta(this).contains("codigo") && !Leitura.gaveta(this).contains(posto())) {
            pronto();
            return;
        }
        setContentView(R.layout.configura);
        findViewById(R.id.salva).setOnClickListener(v -> salva());
    }

    private void salva() {
        EditText campo = findViewById(R.id.codigo);
        TextView recado = findViewById(R.id.recado);
        Button botao = findViewById(R.id.salva);
        String codigo = campo.getText().toString().trim().toLowerCase(Locale.ROOT);
        if (!codigo.matches("[a-z0-9]{32}")) {
            recado.setText(R.string.codigo_torto);
            return;
        }
        recado.setText("");
        botao.setEnabled(false);
        botao.setText(R.string.lendo);
        new Thread(() -> {
            Leitura.Resultado r = Leitura.le(getApplicationContext(), codigo);
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                if (r == Leitura.Resultado.BOA) {
                    Leitura.gaveta(this).edit().putString("codigo", codigo).apply();
                    Leitura.anota(this, r);
                    pronto();
                    return;
                }
                botao.setEnabled(true);
                botao.setText(R.string.salva);
                recado.setText(r == Leitura.Resultado.CODIGO_NAO_VALE ? R.string.codigo_nao_vale : R.string.sem_leitura);
            });
        }).start();
    }

    private String posto() {
        return "posto:" + id;
    }

    private void pronto() {
        Leitura.gaveta(this).edit().putBoolean(posto(), true).apply();
        Atualiza.agenda(this);
        Widget.desenhaTodos(this);
        setResult(RESULT_OK, resposta());
        finish();
    }

    private Intent resposta() {
        return new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
    }
}
