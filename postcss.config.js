module.exports = {
  plugins: [
    require('autoprefixer'),
    process.env.NODE_ENV === 'production' ? require('cssnano')({
      preset: ['default', {
        discardComments: { removeAll: true },
        normalizeWhitespace: true,
        minifySelectors: true,
        minifyParams: true,
        minifyFontValues: true,
        colormin: true,
        calc: true,
        convertValues: true,
        discardDuplicates: true,
        discardEmpty: true,
        discardOverridden: true,
        discardUnused: false, // Keep to avoid breaking styles
        mergeIdents: false, // Keep to avoid breaking animations
        mergeRules: true,
        mergeLonghand: true,
        normalizeCharset: true,
        normalizeDisplayValues: true,
        normalizePositions: true,
        normalizeRepeatStyle: true,
        normalizeString: true,
        normalizeTimingFunctions: true,
        normalizeUnicode: true,
        normalizeUrl: true,
        orderedValues: true,
        reduceIdents: false, // Keep to avoid breaking animations
        reduceInitial: true,
        reduceTransforms: true,
        svgo: true,
        uniqueSelectors: true,
        zindex: false // Keep to avoid z-index conflicts
      }]
    }) : null
  ].filter(Boolean)
};