/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

package org.pentaho.studio.render;

import com.lowagie.text.Font;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.BaseFont;
import com.lowagie.text.pdf.FontSelector;
import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;

import java.nio.charset.Charset;
import java.nio.charset.CharsetEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * Text for the PDFs (CWBA-449). The built-in Helvetica only has Western European letters and silently drops the rest.
 * Other text gets a font that has it: Liberation Sans, which comes with OpenPDF and is embedded in the file (Greek,
 * Cyrillic, Polish and the like), then the standard Japanese, Chinese and Korean fonts, which the PDF reader supplies.
 */
public final class PdfText {
  private static final Log LOG = LogFactory.getLog( PdfText.class );
  private static final Charset WESTERN = Charset.forName( "windows-1252" );
  /** Font name and encoding, in the order they're tried: Chinese characters alone are taken for Japanese. */
  private static final String[][] FONTS = { { "/font-fallback/LiberationSans-Regular.ttf", BaseFont.IDENTITY_H }, { "HeiseiKakuGo-W5", "UniJIS-UCS2-H" },
    { "STSong-Light", "UniGB-UCS2-H" }, { "MSung-Light", "UniCNS-UCS2-H" }, { "HYGoThic-Medium", "UniKS-UCS2-H" } };

  private PdfText() {
  }

  private static final class Fallback {
    static final List<BaseFont> FONTS = load();

    private static List<BaseFont> load() {
      List<BaseFont> out = new ArrayList<>();
      for ( String[] f : PdfText.FONTS ) {
        try {
          if ( f[ 0 ].startsWith( "/" ) ) {
            try ( java.io.InputStream in = BaseFont.class.getResourceAsStream( f[ 0 ] ) ) {
              out.add( BaseFont.createFont( "LiberationSans.ttf", f[ 1 ], BaseFont.EMBEDDED, true, in.readAllBytes(), null ) );
            }
          } else {
            out.add( BaseFont.createFont( f[ 0 ], f[ 1 ], BaseFont.NOT_EMBEDDED ) );
          }
        } catch ( Exception | LinkageError e ) {
          LOG.warn( "PDFs can't use the font " + f[ 0 ], e );
        }
      }
      return out;
    }
  }

  public static Paragraph paragraph( String text, Font font ) {
    return new Paragraph( phrase( text, font ) );
  }

  /** {@code text} in {@code font}, or in fonts of the same size, style and color that have its characters. */
  public static Phrase phrase( String text, Font font ) {
    CharsetEncoder western = WESTERN.newEncoder();
    String s = text == null ? "" : text;
    if ( western.canEncode( s ) || Fallback.FONTS.isEmpty() ) {
      return new Phrase( s, font );
    }
    String name = font.getBaseFont() == null ? font.getFamilyname() : font.getBaseFont().getPostscriptFontName();
    int style = Math.max( 0, font.getStyle() ) | ( name.contains( "Bold" ) ? Font.BOLD : 0 ) | ( name.contains( "Oblique" ) ? Font.ITALIC : 0 );
    FontSelector fonts = new FontSelector();
    Fallback.FONTS.forEach( b -> fonts.addFont( new Font( b, font.getSize(), style, font.getColor() ) ) );
    Phrase out = fonts.process( s );
    out.setLeading( font.getSize() * 1.5f );
    return out;
  }
}
