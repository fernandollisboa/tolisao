package br.com.tolisa.widget;

/** Os três widgets: o que muda de um pro outro. Medidas em dp (letra em sp). */
enum Tamanho {
    PEQUENO(WidgetPequeno.class, R.layout.widget_pequeno, 168, 29, 36 + 4),
    EM_PE(WidgetEmPe.class, R.layout.widget_em_pe, 168, 29, 36 + 4),
    MAIOR(Widget.class, R.layout.widget, 258, 34, 40 + 8 + 44 + 8);

    final Class<? extends Widget> provedor;
    final int layout;
    /** a largura quando o launcher não diz */
    final int largura;
    final int letraTotal;
    /** o que os botões tomam da linha do total */
    final int botoes;

    Tamanho(Class<? extends Widget> provedor, int layout, int largura, int letraTotal, int botoes) {
        this.provedor = provedor;
        this.layout = layout;
        this.largura = largura;
        this.letraTotal = letraTotal;
        this.botoes = botoes;
    }

    static Tamanho de(Class<?> provedor) {
        for (Tamanho t : values()) if (t.provedor == provedor) return t;
        return MAIOR;
    }
}
