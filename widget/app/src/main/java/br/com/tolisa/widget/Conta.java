package br.com.tolisa.widget;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** O que a API responde, pronto pra mostrar. Dinheiro é centavo inteiro até virar texto. */
final class Conta {
    record Linha(String nome, String evento, long centavos) {}

    /** as cores de gente do app (a PALETTE do app.js) */
    static final int[] GENTE = {
        0xff8a5345, 0xff3c7177, 0xff531c8a, 0xffa14b83, 0xff001bb2, 0xff2472b2, 0xffb224b2, 0xff4c3b75, 0xff751742, 0xff0050b2,
    };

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

    /** a cor de cada linha: sai do nome, pra não mudar quando alguém paga; se já pegaram, vai pra próxima livre */
    static int[] cores(List<Linha> linhas) {
        Map<String, Integer> donos = new HashMap<>();
        int[] r = new int[linhas.size()];
        for (int i = 0; i < r.length; i++) {
            String nome = linhas.get(i).nome.trim().toLowerCase(Locale.ROOT);
            Integer cor = donos.get(nome);
            if (cor == null) {
                cor = Math.floorMod(nome.hashCode(), GENTE.length);
                for (int k = 0; k < GENTE.length && donos.containsValue(cor); k++) cor = (cor + 1) % GENTE.length;
                donos.put(nome, cor);
            }
            r[i] = GENTE[cor];
        }
        return r;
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
