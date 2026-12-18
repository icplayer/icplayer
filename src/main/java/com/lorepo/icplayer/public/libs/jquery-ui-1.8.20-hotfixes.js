/*!
 * Security hotfixes for jQuery UI 1.8.20 (runtime patch, no changes to the library file)
 *
 * Load this AFTER jquery-ui-1.8.20.js and BEFORE any code that creates widgets.
 * Applies only if $.ui.version is exactly "1.8.20"; applying twice is a no-op.
 * NOTE: like the jQuery hotfix, it changes jQuery UI for the whole page.
 * To patch a jQuery object that is not window.jQuery (e.g. after noConflict(true)),
 * call window.jQueryUISecurityHotfix1820( thatJQuery ).
 *
 * Portions (datepicker _updateAlternate) are adapted from jQuery UI 1.8.20,
 * Copyright 2012, AUTHORS.txt (http://jqueryui.com/about), used under the MIT license
 * (http://jquery.org/license). The fix approach follows jQuery UI 1.10 / 1.13 (MIT).
 *
 *   CVE-2010-5312   Dialog "title" option rendered as HTML        -> escaped (opt-out: titleIsHtml)
 *   CVE-2021-41182  Datepicker "altField" passed to $()            -> resolved with $(document).find()
 *   CVE-2021-41183  Datepicker *Text options rendered as HTML      -> escaped (opt-out: textIsHtml)
 *   CVE-2021-41184  .position() "of" option passed to $()          -> resolved with $(document).find()
 *
 * Not applicable to 1.8.20 (often reported by scanners anyway):
 *   CVE-2012-6662 (Tooltip widget - added in 1.9), CVE-2022-31160 (Checkboxradio - added in 1.12),
 *   CVE-2016-7103 (Dialog closeText - 1.8.20 already inserts it with .text()).
 */
(function ( window ) {
	"use strict";

	function apply( $ ) {

		function warn( message ) {
			if ( window.console && window.console.warn ) {
				window.console.warn( "[jQuery UI security hotfix] " + message );
			}
		}

		if ( !$ || !$.ui ) {
			warn( "jQuery UI not found - hotfix not applied." );
			return false;
		}
		if ( $.ui.securityHotfix ) {
			return true;
		}
		// Some fixes copy 1.8.20 internals, so never touch another version
		if ( $.ui.version !== "1.8.20" ) {
			warn( "jQuery UI " + $.ui.version + " found, but this hotfix is only for 1.8.20 - hotfix not applied." );
			return false;
		}

		// Escapes markup but keeps existing character references such as "&#x3c;", "&laquo;"
		// or "&nbsp;" working - the bundled 1.8 translations rely on them, and an entity
		// reference cannot introduce new markup.
		function escapeHtml( value ) {
			return String( value )
				.replace( /&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#[0-9]+|#[xX][0-9a-fA-F]+);)/g, "&amp;" )
				.replace( /</g, "&lt;" )
				.replace( />/g, "&gt;" )
				.replace( /"/g, "&quot;" )
				.replace( /'/g, "&#39;" );
		}

		// A string is resolved as a selector inside the document, never parsed as HTML.
		// Elements, jQuery objects, window, document and events are passed through unchanged.
		function safeTarget( target ) {
			return typeof target === "string" ? $( document ).find( target ) : target;
		}

		/* ---------------------------------------------------------------------------
		 * CVE-2010-5312: Dialog title
		 * Set titleIsHtml: true on a dialog (or globally on $.ui.dialog.prototype.options)
		 * only where the title is trusted markup.
		 * ------------------------------------------------------------------------- */
		if ( $.ui.dialog ) {
			var dialogProto = $.ui.dialog.prototype,
				origDialogCreate = dialogProto._create,
				origDialogSetOption = dialogProto._setOption;

			dialogProto.options.titleIsHtml = false;

			dialogProto._create = function () {
				var options = this.options, rawTitle, attrTitle;

				if ( options.titleIsHtml ) {
					return origDialogCreate.apply( this, arguments );
				}

				attrTitle = this.element.attr( "title" );
				rawTitle = options.title || ( typeof attrTitle === "string" ? attrTitle : "" );

				// Hand the original code an already-escaped title, then restore the raw
				// value so that dialog("option", "title") returns what the caller passed in.
				options.title = rawTitle ? escapeHtml( rawTitle ) : "";
				try {
					return origDialogCreate.apply( this, arguments );
				} finally {
					options.title = rawTitle;
				}
			};

			dialogProto._setOption = function ( key, value ) {
				if ( key === "title" && !this.options.titleIsHtml && value ) {
					var result = origDialogSetOption.call( this, key, escapeHtml( value ) );
					this.options.title = value;
					return result;
				}
				return origDialogSetOption.apply( this, arguments );
			};
		}

		/* ---------------------------------------------------------------------------
		 * Datepicker
		 * ------------------------------------------------------------------------- */
		if ( $.datepicker ) {
			var dp = $.datepicker,
				origGet = dp._get,
				// Options that 1.8.20 concatenates into HTML strings
				textOptions = {
					appendText: 1, closeText: 1, currentText: 1, prevText: 1,
					nextText: 1, weekHeader: 1, yearSuffix: 1, buttonText: 1
				},
				// Run through formatDate() when navigationAsDateFormat is on
				navOptions = { prevText: 1, nextText: 1, currentText: 1 };

			dp._defaults.textIsHtml = false;

			// CVE-2021-41183: *Text options
			dp._get = function ( inst, name ) {
				var value = origGet.apply( this, arguments );

				if ( !textOptions[ name ] || typeof value !== "string" || !value ||
						origGet.call( this, inst, "textIsHtml" ) ) {
					return value;
				}

				// Escaping before formatDate() would corrupt entities ("&amp;" contains the
				// "m" format token), so these stay unescaped in that mode - keep them static.
				if ( navOptions[ name ] && origGet.call( this, inst, "navigationAsDateFormat" ) ) {
					return value;
				}

				// buttonText only reaches .html() for a plain text button; otherwise it goes
				// into alt/title attributes via .attr(), which is already safe.
				if ( name === "buttonText" &&
						( origGet.call( this, inst, "buttonImageOnly" ) ||
							origGet.call( this, inst, "buttonImage" ) !== "" ) ) {
					return value;
				}

				return escapeHtml( value );
			};

			// CVE-2021-41182: altField (same logic as 1.8.20, but never parses HTML)
			dp._updateAlternate = function ( inst ) {
				var altField = this._get( inst, "altField" );
				if ( altField ) {
					var altFormat = this._get( inst, "altFormat" ) || this._get( inst, "dateFormat" ),
						date = this._getDate( inst ),
						dateStr = this.formatDate( altFormat, date, this._getFormatConfig( inst ) );
					safeTarget( altField ).each( function () {
						$( this ).val( dateStr );
					} );
				}
			};
		}

		/* ---------------------------------------------------------------------------
		 * CVE-2021-41184: .position({ of: ... })
		 * ------------------------------------------------------------------------- */
		if ( $.ui.position && $.fn.position ) {
			var origPosition = $.fn.position;
			$.fn.position = function ( options ) {
				if ( options && typeof options.of === "string" ) {
					options = $.extend( {}, options, { of: safeTarget( options.of ) } );
					return origPosition.call( this, options );
				}
				return origPosition.apply( this, arguments );
			};
		}

		$.ui.securityHotfix = { target: "1.8.20", applied: [ "CVE-2010-5312", "CVE-2021-41182", "CVE-2021-41183", "CVE-2021-41184" ] };
		return true;
	}

	window.jQueryUISecurityHotfix1820 = apply;
	apply( window.jQuery );

})( window );
