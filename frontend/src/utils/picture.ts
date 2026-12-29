/**
 * A large picture with its small copy (`town-s.jpg`, 960 pixels wide): phones load a quarter of the data.
 * New large picture: sips -Z 960 -s formatOptions 70 town.jpg --out town-s.jpg
 */
export const picture = (src: string) => ({
  src,
  srcSet: `${src.replace('.jpg', '-s.jpg')} 960w, ${src} 1920w`,
  sizes: '(max-width: 700px) 60vw, 100vw',
});
