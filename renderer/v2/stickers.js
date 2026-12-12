/* Vía v2 — Official Google Noto Animated Stickers (512px WebP, 0 trackers, 0 paid APIs) */
(() => {
  const noto = (cp) => `https://fonts.gstatic.com/s/e/notoemoji/latest/${cp}/512.webp`;

  window.VIA_STICKER_PACKS = [
    {
      id: 'via',
      label: 'Destacados',
      items: [
        { id: 'fire', title: 'Fuego total', src: noto('1f525') },
        { id: 'mate', title: 'Unos mates', src: noto('1f9c9') },
        { id: 'rocket', title: 'Ship it!', src: noto('1f680') },
        { id: 'party', title: 'Festejo', src: noto('1f389') },
        { id: 'bolt', title: 'Directo P2P', src: noto('26a1') },
        { id: 'trophy', title: 'Crack', src: noto('1f3c6') },
        { id: 'coffee', title: 'Cafeína', src: noto('2615') },
        { id: 'target', title: 'En el blanco', src: noto('1f3af') },
      ],
    },
    {
      id: 'react',
      label: 'Reacciones',
      items: [
        { id: 'joy', title: 'Jajaja', src: noto('1f602') },
        { id: 'heart', title: 'Amor', src: noto('2764_fe0f') },
        { id: 'mindblown', title: 'Mente explotada', src: noto('1f92f') },
        { id: 'clap', title: 'Aplausos', src: noto('1f44f') },
        { id: 'eyes', title: 'Ojo ahí', src: noto('1f440') },
        { id: 'partying', title: 'A festejar', src: noto('1f973') },
        { id: 'cool', title: 'Facha', src: noto('1f60e') },
        { id: 'thinking', title: 'Pensando', src: noto('1f914') },
      ],
    },
    {
      id: 'gestures',
      label: 'Gestos',
      items: [
        { id: 'thumbsup', title: 'Todo bien', src: noto('1f44d') },
        { id: 'hearthands', title: 'Gracias', src: noto('1faf6') },
        { id: 'salute', title: 'A la orden', src: noto('1fae1') },
        { id: 'raised', title: 'Vamooo', src: noto('1f64c') },
        { id: 'handshake', title: 'Trato hecho', src: noto('1f91d') },
        { id: 'muscle', title: 'A meterle', src: noto('1f4aa') },
        { id: 'sparkles', title: 'Magia', src: noto('2728') },
        { id: '100', title: '100%', src: noto('1f4af') },
      ],
    },
  ];
})();
