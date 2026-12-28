package br.com.tolisa.widget;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** O que a API responde, pronto pra mostrar. Dinheiro é centavo inteiro até virar texto. */
final class Conta {
    record Linha(String nome, String evento, long centavos) {}

    final long meDevem;
    final long euDevo;
    final boolean faltam;
    /** quem me deve, do maior valor pro menor */
    final List<Linha> linhas = new ArrayList<>();

    Conta(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        meDevem = centavos(o.getDouble("me_devem"));
        euDevo = centavos(o.getDouble("eu_devo"));
        faltam = o.optInt("nao_consegui_ler") > 0;
        JSONArray eventos = o.getJSONArray("eventos");
        for (int i = 0; i < eventos.length(); i++) {
            JSONObject e = eventos.getJSONObject(i);
            JSONArray gente = e.getJSONArray("me_deve");
            for (int j = 0; j < gente.length(); j++) {
                JSONObject p = gente.getJSONObject(j);
                linhas.add(new Linha(p.getString("nome"), e.getString("evento"), centavos(p.getDouble("valor"))));
            }
        }
        linhas.sort((a, b) -> Long.compare(b.centavos, a.centavos));
    }

    boolean quite() {
        return meDevem == 0 && euDevo == 0;
    }

    private static long centavos(double reais) {
        return Math.round(reais * 100);
    }

    /** 123456 → "R$ 1.234,56", com espaço que não quebra */
    static String reais(long centavos) {
        return "R$\u00a0" + numero(centavos);
    }

    /** 123456 → "1.234,56" */
    static String numero(long centavos) {
        String inteiro = String.format(Locale.US, "%,d", centavos / 100).replace(',', '.');
        return String.format(Locale.US, "%s,%02d", inteiro, centavos % 100);
    }
}
