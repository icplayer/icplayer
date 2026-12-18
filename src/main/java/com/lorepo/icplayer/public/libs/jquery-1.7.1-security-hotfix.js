/*!
 * Runtime security hotfixes for jQuery 1.7.1
 *
 * Load this AFTER jQuery 1.7.1. The jQuery file itself is not modified: the fixes are
 * applied to the jQuery object at runtime, through properties jQuery 1.7.1 exposes publicly.
 * NOTE: they apply to that jQuery object for the whole page, i.e. also to code of the
 * page that loaded jQuery, not only to your own code.
 *
 *   CVE-2012-6708   $(string) treats strings with leading text as HTML   (fn.init)
 *   CVE-2019-11358  Object.prototype pollution via $.extend(true, ...)   (extend)
 *   CVE-2020-11022  HTML rewritten (<x/> -> <x></x>) before insertion    (clean, fn.html)
 *   CVE-2020-11023  <option> HTML parsed inside a <select> wrapper       (clean)
 *   CVE-2020-7656   .load(url + " selector") misses "</script >"         (fn.load)
 *   CVE-2015-9251   cross-domain responses executed as script            (ajaxPrefilter)
 *
 * Safety: nothing is changed unless jQuery.fn.jquery is exactly "1.7.1", because some of
 * the replacements copy 1.7.1 internals. Applying twice is a no-op. To patch a jQuery
 * object that is not window.jQuery (e.g. after noConflict(true)), call
 * window.jQuerySecurityHotfix171( thatJQuery ).
 * After loading, jQuery.securityHotfix lists the fixes that were applied.
 *
 * Portions are adapted from jQuery 1.7.1 (Copyright 2011, John Resig) and later jQuery
 * releases (Copyright jQuery Foundation and other contributors), used under the MIT
 * license: http://jquery.org/license
 */
(function ( window ) {
	"use strict";

	var SUPPORTED_VERSION = "1.7.1";

	function warn( message ) {
		if ( window.console && window.console.warn ) {
			window.console.warn( "[jQuery security hotfix] " + message );
		}
	}

	function apply( jQuery ) {
		if ( !jQuery || !jQuery.fn ) {
			warn( "jQuery not found - hotfix not applied." );
			return false;
		}
		if ( jQuery.securityHotfix ) {
			return true;
		}
		if ( jQuery.fn.jquery !== SUPPORTED_VERSION ) {
			warn( "jQuery " + jQuery.fn.jquery + " found, but this hotfix is only for " +
				SUPPORTED_VERSION + " - hotfix not applied." );
			return false;
		}

		var document = window.document,
			applied = [];

		/* -----------------------------------------------------------------------
		 * CVE-2019-11358: jQuery.extend without __proto__ (1.7.1 code + 3.4.0 fix)
		 * --------------------------------------------------------------------- */
		jQuery.extend = jQuery.fn.extend = function () {
			var options, name, src, copy, copyIsArray, clone,
				target = arguments[ 0 ] || {},
				i = 1,
				length = arguments.length,
				deep = false;

			if ( typeof target === "boolean" ) {
				deep = target;
				target = arguments[ 1 ] || {};
				i = 2;
			}
			if ( typeof target !== "object" && !jQuery.isFunction( target ) ) {
				target = {};
			}
			if ( length === i ) {
				target = this;
				--i;
			}
			for ( ; i < length; i++ ) {
				if ( ( options = arguments[ i ] ) != null ) {
					for ( name in options ) {
						src = target[ name ];
						copy = options[ name ];

						// SECURITY: skip __proto__ (CVE-2019-11358); prevent never-ending loop
						if ( name === "__proto__" || target === copy ) {
							continue;
						}
						if ( deep && copy && ( jQuery.isPlainObject( copy ) ||
								( copyIsArray = jQuery.isArray( copy ) ) ) ) {
							if ( copyIsArray ) {
								copyIsArray = false;
								clone = src && jQuery.isArray( src ) ? src : [];
							} else {
								clone = src && jQuery.isPlainObject( src ) ? src : {};
							}
							target[ name ] = jQuery.extend( deep, clone, copy );
						} else if ( copy !== undefined ) {
							target[ name ] = copy;
						}
					}
				}
			}
			return target;
		};
		applied.push( "CVE-2019-11358" );

		/* -----------------------------------------------------------------------
		 * CVE-2012-6708: a string is HTML only if it starts with "<" (leading
		 * whitespace allowed). Strings that 1.7.1 used to parse as HTML only because
		 * of its looser check are handled as selectors, as in jQuery >= 1.9.
		 * --------------------------------------------------------------------- */
		var origInit = jQuery.fn.init,
			rquickOld = /^(?:[^#<]*(<[\w\W]+>)[^>]*$|#([\w\-]*)$)/,
			rquickNew = /^(?:\s*(<[\w\W]+>)[^>]*|#([\w\-]*))$/;

		var init = jQuery.fn.init = function ( selector, context, rootjQuery ) {
			if ( typeof selector === "string" &&
					!( selector.charAt( 0 ) === "<" &&
						selector.charAt( selector.length - 1 ) === ">" && selector.length >= 3 ) ) {
				var oldMatch = rquickOld.exec( selector ),
					newMatch;
				if ( oldMatch && oldMatch[ 1 ] ) {
					newMatch = rquickNew.exec( selector );
					if ( !newMatch || !newMatch[ 1 ] ) {
						// Same as 1.7.1's own selector branch
						return !context || context.jquery ?
							( context || rootjQuery || jQuery( document ) ).find( selector ) :
							this.constructor( context ).find( selector );
					}
				}
			}
			return origInit.call( this, selector, context, rootjQuery );
		};
		init.prototype = jQuery.fn;
		applied.push( "CVE-2012-6708" );

		/* -----------------------------------------------------------------------
		 * CVE-2020-11022 / CVE-2020-11023: HTML strings that 1.7.1 would rewrite
		 * (self-closing tags) or wrap in <select> (option/optgroup) are parsed here
		 * instead, with the 3.5.0 behaviour, and handed to the original jQuery.clean
		 * as DOM nodes. All other strings go through the original code unchanged.
		 * --------------------------------------------------------------------- */
		var origClean = jQuery.clean,
			origHtml = jQuery.fn.html,
			rxhtmlTag = /<(?!area|br|col|embed|hr|img|input|link|meta|param)(([\w:]+)[^>]*)\/>/i,
			rtagName = /<([\w:]+)/,
			rhtml = /<|&#?\w+;/,
			rtbody = /<tbody/i,
			rleadingWhitespace = /^\s+/,
			nodeNames = "abbr|article|aside|audio|canvas|datalist|details|figcaption|figure|footer|" +
				"header|hgroup|mark|meter|nav|output|progress|section|summary|time|video",
			wrapMap = {
				legend: [ 1, "<fieldset>", "</fieldset>" ],
				thead: [ 1, "<table>", "</table>" ],
				tr: [ 2, "<table><tbody>", "</tbody></table>" ],
				td: [ 3, "<table><tbody><tr>", "</tr></tbody></table>" ],
				col: [ 2, "<table><tbody></tbody><colgroup>", "</colgroup></table>" ],
				area: [ 1, "<map>", "</map>" ],
				_default: [ 0, "", "" ]
			},
			optionNeedsWrap,
			documentSafeFragment;

		wrapMap.tbody = wrapMap.tfoot = wrapMap.colgroup = wrapMap.caption = wrapMap.thead;
		wrapMap.th = wrapMap.td;
		if ( !jQuery.support.htmlSerialize ) {
			wrapMap._default = [ 1, "div<div>", "</div>" ];
		}

		// Only browsers that cannot create <option> via innerHTML (IE <= 9) keep the wrapper
		( function () {
			var div = document.createElement( "div" );
			div.innerHTML = "<option></option>";
			optionNeedsWrap = !div.lastChild;
			if ( optionNeedsWrap ) {
				wrapMap.optgroup = wrapMap.option = [ 1, "<select multiple='multiple'>", "</select>" ];
			}
		} )();

		// HTML5 element shim for old IE (as in 1.7.1)
		function createSafeFragment( doc ) {
			var list = nodeNames.split( "|" ),
				safeFrag = doc.createDocumentFragment();
			if ( safeFrag.createElement ) {
				while ( list.length ) {
					safeFrag.createElement( list.pop() );
				}
			}
			return safeFrag;
		}

		function needsSafeParse( html ) {
			if ( !rhtml.test( html ) ) {
				return false;
			}
			if ( rxhtmlTag.test( html ) ) {
				return true;
			}
			var tag = ( rtagName.exec( html ) || [ "", "" ] )[ 1 ].toLowerCase();
			return !optionNeedsWrap && ( tag === "option" || tag === "optgroup" );
		}

		// String branch of 1.7.1's jQuery.clean, minus the "XHTML" rewrite
		function parseHtml( html, context ) {
			var tag = ( rtagName.exec( html ) || [ "", "" ] )[ 1 ].toLowerCase(),
				wrap = wrapMap[ tag ] || wrapMap._default,
				depth = wrap[ 0 ],
				div = context.createElement( "div" ),
				j;

			if ( context === document ) {
				documentSafeFragment = documentSafeFragment || createSafeFragment( document );
				documentSafeFragment.appendChild( div );
			} else {
				createSafeFragment( context ).appendChild( div );
			}

			div.innerHTML = wrap[ 1 ] + html + wrap[ 2 ];

			while ( depth-- ) {
				div = div.lastChild;
			}

			if ( !jQuery.support.tbody ) {
				var hasBody = rtbody.test( html ),
					tbody = tag === "table" && !hasBody ?
						div.firstChild && div.firstChild.childNodes :
						wrap[ 1 ] === "<table>" && !hasBody ? div.childNodes : [];

				for ( j = tbody.length - 1; j >= 0; --j ) {
					if ( jQuery.nodeName( tbody[ j ], "tbody" ) && !tbody[ j ].childNodes.length ) {
						tbody[ j ].parentNode.removeChild( tbody[ j ] );
					}
				}
			}

			if ( !jQuery.support.leadingWhitespace && rleadingWhitespace.test( html ) ) {
				div.insertBefore( context.createTextNode( rleadingWhitespace.exec( html )[ 0 ] ),
					div.firstChild );
			}

			return jQuery.makeArray( div.childNodes );
		}

		jQuery.clean = function ( elems, context, fragment, scripts ) {
			var copy = null,
				doc = context || document,
				i, elem;

			if ( typeof doc.createElement === "undefined" ) {
				doc = doc.ownerDocument || doc[ 0 ] && doc[ 0 ].ownerDocument || document;
			}

			for ( i = 0; ( elem = elems[ i ] ) != null; i++ ) {
				if ( typeof elem === "string" && needsSafeParse( elem ) ) {
					copy = copy || Array.prototype.slice.call( elems );
					copy[ i ] = parseHtml( elem, doc );
				}
			}

			return origClean.call( this, copy || elems, context, fragment, scripts );
		};

		// .html(string) would rewrite self-closing tags before its innerHTML shortcut;
		// such strings take 1.7.1's own fallback path (empty + append) instead.
		jQuery.fn.html = function ( value ) {
			if ( typeof value === "string" && rxhtmlTag.test( value ) ) {
				return this.empty().append( value );
			}
			return origHtml.apply( this, arguments );
		};
		applied.push( "CVE-2020-11022", "CVE-2020-11023" );

		/* -----------------------------------------------------------------------
		 * CVE-2020-7656: .load() (1.7.1 code) with a <script> regex that also
		 * matches closing tags like "</script >". .load(handler) event binding is
		 * passed through to the original method.
		 * --------------------------------------------------------------------- */
		var origLoad = jQuery.fn.load,
			rscript = /<script\b[^<]*(?:(?!<\/script\s*>)<[^<]*)*<\/script\s*>/gi;

		jQuery.fn.load = function ( url, params, callback ) {
			if ( typeof url !== "string" ) {
				return origLoad.apply( this, arguments );
			} else if ( !this.length ) {
				return this;
			}

			var selector,
				off = url.indexOf( " " );
			if ( off >= 0 ) {
				selector = url.slice( off, url.length );
				url = url.slice( 0, off );
			}

			var type = "GET";
			if ( params ) {
				if ( jQuery.isFunction( params ) ) {
					callback = params;
					params = undefined;
				} else if ( typeof params === "object" ) {
					params = jQuery.param( params, jQuery.ajaxSettings.traditional );
					type = "POST";
				}
			}

			var self = this;
			jQuery.ajax( {
				url: url,
				type: type,
				dataType: "html",
				data: params,
				complete: function ( jqXHR, status, responseText ) {
					responseText = jqXHR.responseText;
					if ( jqXHR.isResolved() ) {
						jqXHR.done( function ( r ) {
							responseText = r;
						} );
						self.html( selector ?
							jQuery( "<div>" ).append( responseText.replace( rscript, "" ) ).find( selector ) :
							responseText );
					}
					if ( callback ) {
						self.each( callback, [ responseText, status, jqXHR ] );
					}
				}
			} );

			return this;
		};
		applied.push( "CVE-2020-7656" );

		/* -----------------------------------------------------------------------
		 * CVE-2015-9251: cross-domain responses are not evaluated as script unless
		 * dataType "script"/"jsonp" is requested explicitly (fix from 1.12 / 3.0).
		 * --------------------------------------------------------------------- */
		jQuery.ajaxPrefilter( function ( s ) {
			if ( s.crossDomain ) {
				s.contents.script = false;
			}
		} );
		applied.push( "CVE-2015-9251" );

		jQuery.securityHotfix = { target: SUPPORTED_VERSION, applied: applied };
		return true;
	}

	window.jQuerySecurityHotfix171 = apply;
	apply( window.jQuery );

})( window );
