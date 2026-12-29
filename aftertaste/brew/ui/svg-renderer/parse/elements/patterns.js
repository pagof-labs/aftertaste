// prettier-ignore
class Patterns {

  // string patterns
  static spaceS                   = " *";

  static sepS                     = Patterns.spaceS + ",?" + Patterns.spaceS;

  static numericS                 = "-?([0-9]*\\.?[0-9]*)";

  static viewBoxS                 = Patterns.spaceS +
                                    "(" + Patterns.numericS + ")" + Patterns.spaceS +
                                    "(" + Patterns.numericS + ")" + Patterns.spaceS +
                                    "(" + Patterns.numericS + ")" + Patterns.spaceS +
                                    "(" + Patterns.numericS + ")" +
                                    Patterns.spaceS;

  static matrixS                  = "matrix\\((" + Patterns.numericS + ")" + Patterns.sepS +
                                             "(" + Patterns.numericS + ")" + Patterns.sepS +
                                             "(" + Patterns.numericS + ")" + Patterns.sepS +
                                             "(" + Patterns.numericS + ")" + Patterns.sepS +
                                             "(" + Patterns.numericS + ")" + Patterns.sepS +
                                             "(" + Patterns.numericS + ")\\)";

  static pathMovetoS              = "(M|m) *" + "(((" + Patterns.numericS + ")" + Patterns.sepS + "(" + Patterns.numericS + ")" + Patterns.sepS + ")+)";

  static pathLinetoS              = "(L|l) *" + "(((" + Patterns.numericS + ")" + Patterns.sepS + "(" + Patterns.numericS + ")" + Patterns.sepS + ")+)";

  static pathHorizontalS          = "(H|h) *" + "(((" + Patterns.numericS + ")" + Patterns.sepS + ")+)";

  static pathVerticalS            = "(V|v) *" + "(((" + Patterns.numericS + ")" + Patterns.sepS + ")+)";

  static pathQuadraticS           = "(Q|q) *" + "(((" + Patterns.numericS + ")" + Patterns.sepS + "(" + Patterns.numericS + ")" + Patterns.sepS + ")+)";

  static pathQuadraticSmoothS     = "(T|t) *" + "(((" + Patterns.numericS + ")" + Patterns.sepS + "(" + Patterns.numericS + ")" + Patterns.sepS + ")+)";

  static pathCubicS               = "(C|c) *" + "(((" + Patterns.numericS + ")" + Patterns.sepS + "(" + Patterns.numericS + ")" + Patterns.sepS + ")+)";

  static pathCubicSmoothS         = "(S|s) *" + "(((" + Patterns.numericS + ")" + Patterns.sepS + "(" + Patterns.numericS + ")" + Patterns.sepS + ")+)";

  static pathClosepathS           = "(Z|z) *";

  // private static String pathS = "(H|h|V|v|C|c|S|s|T|t|A|a)";

  static pointSequenceS           = "(" + Patterns.numericS + ")" + Patterns.sepS + "(" + Patterns.numericS + ")(" + Patterns.sepS + ").*";

  static rotateS                  = "matrix\\((" + Patterns.numericS + ")" + Patterns.sepS +
                                             "(" + Patterns.numericS + ")" + Patterns.sepS +
                                             "(" + Patterns.numericS + ")" + Patterns.sepS +
                                             "(" + Patterns.numericS + ")\\)";

  static translateS               = "translate\\((" + Patterns.numericS + ")" + Patterns.sepS +
                                                "(" + Patterns.numericS + ")\\)";	

  // Patterns
  static viewBox                  = new RegExp("^" + Patterns.viewBoxS);
  static matrix                   = new RegExp("^" + Patterns.matrixS);
  static rotate                   = new RegExp("^" + Patterns.rotateS);
  static sep                      = new RegExp("^" + Patterns.sepS);
  static translate                = new RegExp("^" + Patterns.translateS);
  static pointSequence            = new RegExp("^" + Patterns.pointSequenceS, "d");
  static pathClosepath            = new RegExp("^" + Patterns.pathClosepathS, "d");
  static pathCubic                = new RegExp("^" + Patterns.pathCubicS, "d");
  static pathCubicSmooth          = new RegExp("^" + Patterns.pathCubicSmoothS, "d");
  static pathLineto               = new RegExp("^" + Patterns.pathLinetoS, "d");
  static pathHorizontal           = new RegExp("^" + Patterns.pathHorizontalS, "d");
  static pathVertical             = new RegExp("^" + Patterns.pathVerticalS, "d");
  static pathMoveto               = new RegExp("^" + Patterns.pathMovetoS, "d");
  static pathQuadratic            = new RegExp("^" + Patterns.pathQuadraticS, "d");
  static pathQuadraticSmooth      = new RegExp("^" + Patterns.pathQuadraticSmoothS, "d");
}

exports.Patterns = Patterns;
