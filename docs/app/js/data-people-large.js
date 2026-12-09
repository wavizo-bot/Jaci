'use strict';
/* Versao web publica: a base real do SISS fica apenas no computador da equipe. */
var LARGE_BASE_META = (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && LARGE_BASE_META.total > 0)
  ? LARGE_BASE_META
  : { total: 0, real: false, note: 'Base real fora da versao publica.' };
var LARGE_PATIENTS_COMPACT = (typeof LARGE_PATIENTS_COMPACT !== 'undefined' && Array.isArray(LARGE_PATIENTS_COMPACT))
  ? LARGE_PATIENTS_COMPACT
  : [];
