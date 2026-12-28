package br.com.tolisa.widget;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;

/** A leitura da API (só GET) e a gaveta do aparelho: o código, a última conta boa e a hora dela. */
final class Leitura {
    enum Resultado { BOA, SEM_LEITURA, CODIGO_NAO_VALE }

    private static final String API = "https://tolisa-api.fernando-costa-fd0.workers.dev/meus-eventos";
    private static final int PRAZO_MS = 15_000;

    private Leitura() {}

    static SharedPreferences gaveta(Context c) {
        return c.getSharedPreferences("tolisa", Context.MODE_PRIVATE);
    }

    /** como foi a leitura, pro aviso do widget */
    static void anota(Context c, Resultado r) {
        gaveta(c).edit().putString("resultado", r.name()).remove("lendo").apply();
    }

    /** Lê e guarda. Se falhar, a conta de antes fica como está. Não roda na thread da tela. */
    static Resultado le(Context c, String codigo) {
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(API).openConnection();
            try {
                h.setConnectTimeout(PRAZO_MS);
                h.setReadTimeout(PRAZO_MS);
                h.setUseCaches(false);
                // no cabeçalho, não no endereço: endereço fica em registro
                h.setRequestProperty("Authorization", "Bearer " + codigo);
                int status = h.getResponseCode();
                if (status == 404) return Resultado.CODIGO_NAO_VALE;
                if (status != 200) return Resultado.SEM_LEITURA;
                String json = texto(h.getInputStream());
                new Conta(json); // torta, nem guarda
                gaveta(c).edit()
                        .putString("conta", json)
                        .putLong("quando", System.currentTimeMillis())
                        .apply();
                return Resultado.BOA;
            } finally {
                h.disconnect();
            }
        } catch (IOException | JSONException e) {
            return Resultado.SEM_LEITURA;
        }
    }

    private static String texto(InputStream in) throws IOException {
        try (in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
