package br.com.tolisa.widget;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.text.TextPaint;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.widget.RemoteViews;

/** Texto na VT323, como imagem: o Android não deixa widget usar fonte própria num TextView. */
final class Letra {
    private final Context claro;
    private final Context escuro;
    private final Context agora;
    private final DisplayMetrics tela;

    Letra(Context c) {
        agora = c;
        claro = com(c, Configuration.UI_MODE_NIGHT_NO);
        escuro = com(c, Configuration.UI_MODE_NIGHT_YES);
        tela = c.getResources().getDisplayMetrics();
    }

    private static Context com(Context c, int noite) {
        Configuration f = new Configuration(c.getResources().getConfiguration());
        f.uiMode = (f.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | noite;
        return c.createConfigurationContext(f);
    }

    /** escreve no ImageView, cortando com "…" o que passar de `cabe` dp. Devolve a largura que ficou, em dp. */
    float escreve(RemoteViews v, int id, String texto, int sp, int cor, float cabe) {
        TextPaint p = pincel(sp);
        String t = texto.replaceAll("\\s+", " ").trim();
        float max = cabe * tela.density;
        if (p.measureText(t) > max) {
            t = t.substring(0, p.breakText(t, true, Math.max(0, max - p.measureText("…")), null)).trim() + "…";
        }
        poe(v, id, t, p, cor);
        v.setContentDescription(id, texto);
        return p.measureText(t) / tela.density;
    }

    /** o total: em vez de cortar, diminui até caber */
    void escreveInteiro(RemoteViews v, int id, String texto, int sp, int cor, float cabe) {
        TextPaint p = pincel(sp);
        float largura = p.measureText(texto), max = cabe * tela.density;
        if (largura > max) p.setTextSize(p.getTextSize() * max / largura);
        poe(v, id, texto, p, cor);
        v.setContentDescription(id, texto);
    }

    private void poe(RemoteViews v, int id, String t, TextPaint p, int cor) {
        // as duas versões juntas: o launcher troca sozinho quando o celular escurece
        if (Build.VERSION.SDK_INT >= 31) {
            v.setIcon(id, "setImageIcon",
                    Icon.createWithBitmap(desenha(t, p, claro.getColor(cor))),
                    Icon.createWithBitmap(desenha(t, p, escuro.getColor(cor))));
        } else {
            v.setImageViewBitmap(id, desenha(t, p, agora.getColor(cor)));
        }
    }

    private TextPaint pincel(int sp) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(agora.getResources().getFont(R.font.vt323));
        p.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, sp, tela));
        return p;
    }

    private Bitmap desenha(String t, TextPaint p, int cor) {
        Paint.FontMetrics m = p.getFontMetrics();
        Bitmap b = vazio((int) Math.ceil(p.measureText(t)), (int) Math.ceil(m.descent - m.ascent));
        p.setColor(cor);
        new Canvas(b).drawText(t, 0, -m.ascent, p);
        return b;
    }

    private Bitmap vazio(int w, int h) {
        Bitmap b = Bitmap.createBitmap(Math.max(1, w), Math.max(1, h), Bitmap.Config.ARGB_8888);
        b.setDensity(tela.densityDpi);
        return b;
    }
}
