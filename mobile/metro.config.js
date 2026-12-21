const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// expo-sqlite-ийн web хувилбар `wa-sqlite.wasm`-ийг импортолдог. Metro нь `wasm`-ийг
// asset өргөтгөл гэж мэдэхгүй бол шийдэж чадахгүй. Native код .wasm импортолдоггүй
// тул iOS, Android-ийн bundling энэ нэмэлтээс өөрчлөгдөхгүй.
config.resolver.assetExts.push('wasm');

// wa-sqlite нь worker дотор ажиллаж SharedArrayBuffer шаарддаг. Хөтөч үүнийг зөвхөн
// cross-origin-isolated хуудсанд өгдөг тул dev server хариулт бүрт хоёр толгой нэмнэ.
// Expo-гийн өөрийн middleware хадгалагдана.
config.server = config.server ?? {};
const enhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const inner = enhance ? enhance(middleware, server) : middleware;
  return (request, response, next) => {
    response.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    return inner(request, response, next);
  };
};

module.exports = config;
