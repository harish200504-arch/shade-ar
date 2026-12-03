# 3D models

SHADE AR does not need any downloaded 3D model files.

All four sunglasses (Classic, Aviator, Round, Cat-Eye) are generated in code with
Three.js geometry in `src/ar/glassesFactory.js` — lenses, frame rims, nose bridge,
hinges and both temple arms. That keeps the site small and means there are no
model files that can go missing after deployment.

If you later want to use a `.glb` model instead, put it in this folder and load it
with `GLTFLoader` from `three/examples/jsm/loaders/GLTFLoader.js` using
`${import.meta.env.BASE_URL}models/your-file.glb` as the URL.
