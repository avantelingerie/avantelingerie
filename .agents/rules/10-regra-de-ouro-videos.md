# 10 - Regra de Ouro para Criação de Vídeos Demonstrativos e Institucionais

> **Padrão Oficial Aprovado pelo Fundador (28/12/2026)** — Aplica-se a todos os vídeos de demonstração de software, tutoriais, tours de painel, VSLs e institucionais da Avante Lingerie e projetos SaaS do ecossistema.
> **Referência de Pacote Base:** `metodo-video-drop-avante.zip` (anexar/reutilizar nos novos vídeos para adaptar o código em vez de reescrever do zero).

---

## 1. Stack Obrigatória (ZERO Remotion para vídeos de software/telas)

Para vídeos com capturas de tela, zoom dinâmico, destaques em campos e narração sincronizada, **NÃO usar Remotion** (evita jitter de navegador, engasgos de seek e perda de nitidez). Usar **exclusivamente** o pipeline determinístico quadro-a-quadro:

| Ferramenta | Finalidade Obrigatória |
| :--- | :--- |
| **Python + Pillow** | Desenhar cada quadro (1920×1080, 30fps CFR): telas, zoom dinâmico, textos, cartões, mockups de celular/desktop e contornos de destaque |
| **NumPy** | Gerar trilha musical suave nota por nota (4 acordes com arpejo suave, fade in/out graduais) |
| **FFmpeg** | Ler clipes reais (ex.: Google Flow), gravar quadros, unir partes, estampar capa no Frame 0, misturar áudio e exportar MP4 (`-movflags +faststart`) |
| **FFprobe** | Medir duração exata e resolução de cada arquivo antes de montar a timeline |
| **Visualização de Imagens** | Conferir quadros-chave visualmente antes e depois do render para corrigir enquadramentos e cortes |

---

## 2. Arquitetura Modular de Funções (Padrão do Código)

### Movimento e Destaque
- `ease`: curva suave de aceleração e desaceleração (zero trancos).
- `camera` e `view`: recortam a captura em alta resolução e movem o recorte entre pontos marcados no tempo (zoom dinâmico real, sem tremedeira).
- `mark`: desenha o contorno dourado pulsante exatamente ao redor do campo/botão citado na narração.

### Textos e Visual
- `caption` e `withcaps`: legendas limpas com entrada deslizante e saída suave aplicadas por cena.
- `F` e `txt`: tipografia **Poppins** com posicionamento preciso.
- `bg` e `rounded`: fundo em degradê elegante e cantos arredondados.

### Elementos Especiais
- `mobile` e `phone`: vitrine em duas colunas dentro de mockup de celular com rolagem suave.
- `devices`: computador + celular juntos em composição limpa.
- `card`: quadro de exemplo ilustrativo (ex.: pedido, carteira, extrato).
- `flow`: etapas numeradas que surgem uma a uma.

### Montagem
- `clip`: recorta o trecho exato do clipe de vídeo (ex.: removendo partes com etiquetas indesejadas) e ajusta velocidade.
- `scene`: define cada cena com câmera, destaques (`mark`) e legendas (`withcaps`).

---

## 3. Pipeline Obrigatório de Áudio
1. **`silencedetect`:** detectar pausas reais da narração para sincronizar as trocas de cena com precisão.
2. **`loudnorm`:** padronizar volume da voz (clareza consistente do início ao fim).
3. **`amix`:** misturar voz e trilha com a música bem baixa em segundo plano.
4. **`alimiter`:** evitar qualquer estouro/clipping no som final.

---

## 4. Processo Obrigatório de Produção (Com Portões de Aprovação)
1. **Auditoria de Insumos:** analisar telas, guia, narração e clipes; apontar imediatamente falhas ou capturas faltantes antes de codar.
2. **Qualidade de Captura:** priorizar capturas em **DPR 2.0** (máxima nitidez no zoom), captura real de celular e logo em alta resolução.
3. **Amostra Curta (~45s):** gerar amostra inicial para aprovação de ritmo, voz e visual antes de renderizar o vídeo inteiro.
4. **Prévias de Cena:** gerar stills/prévias de todas as cenas-chave e corrigir qualquer repetição ou corte de enquadramento.
5. **Render em Partes + Conferência Final:** renderizar em blocos, unir com FFmpeg, **estampar a capa oficial no Frame 0** (`-movflags +faststart`), conferir quadros do MP4 final e gerar versão 1080p (Site/VPS) + 720p leve (WhatsApp).


---

## 5. Composição VFX Obrigatória: Substituição de Tela (*Screen Replacement*)

> **Adicionado em 29/12/2026** — Técnica cinematográfica usada para inserir telas reais da loja/vitrine em notebooks, celulares e monitores dentro de clipes gravados (ex.: clipes do Google Flow), mantendo realismo total de luz, perspectiva e elementos à frente da tela.
> **Pasta de referência local do método:** `C:\Users\comer\Downloads\metodo-video-drop-avante (1)`

Sempre executar em **4 etapas obrigatórias**:
1. **Rastreamento de movimento (*Motion Tracking*):** acompanhar com precisão as 4 bordas da tela do dispositivo enquanto a câmera se move quadro a quadro.
2. **Ajuste de perspectiva (*Corner Pin*):** projetar e encaixar a captura real da loja/vitrine exatamente nos 4 cantos da tela em perspectiva.
3. **Recorte (*Rotoscopia e Máscara*):** separar objetos em primeiro plano (ex.: tulipas, mãos, moldura) para que a imagem inserida na tela fique naturalmente **atrás** deles.
4. **Integração (*Color Match*):** igualar temperatura de cor, brilho, reflexo e foco/desfoque de profundidade da tela inserida à cena original.
