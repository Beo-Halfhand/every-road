// The sticker cut-out: lift the one character out of a picture painted on a plain backdrop, with the subject lift
// that macOS has built in (macOS 14 or later). Runs on this machine; nothing is sent anywhere.
// Where the lift finds more than one thing (a character and a stray flower beside it), only the largest is kept.
//   cutout <in.png> <out.png>      writes a transparent PNG the size of the input; prints how many things it found
import Foundation
import Vision
import CoreImage
import ImageIO

let args = CommandLine.arguments
guard args.count == 3 else { fputs("usage: cutout <in.png> <out.png>\n", stderr); exit(2) }
let inURL = URL(fileURLWithPath: args[1]), outURL = URL(fileURLWithPath: args[2])
guard let src = CGImageSourceCreateWithURL(inURL as CFURL, nil), let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
  fputs("could not read \(args[1])\n", stderr); exit(3)
}
let req = VNGenerateForegroundInstanceMaskRequest()
let handler = VNImageRequestHandler(cgImage: cg, options: [:])
do { try handler.perform([req]) } catch { fputs("the lift failed: \(error)\n", stderr); exit(4) }
guard let obs = req.results?.first, !obs.allInstances.isEmpty else { fputs("nothing found to lift\n", stderr); exit(5) }

// The largest thing found: the sum of its mask.
var best = obs.allInstances.first!, bestArea = -1.0
if obs.allInstances.count > 1 {
  for i in obs.allInstances {
    guard let m = try? obs.generateScaledMaskForImage(forInstances: IndexSet(integer: i), from: handler) else { continue }
    CVPixelBufferLockBaseAddress(m, .readOnly)
    let w = CVPixelBufferGetWidth(m), h = CVPixelBufferGetHeight(m), row = CVPixelBufferGetBytesPerRow(m)
    var area = 0.0
    if let base = CVPixelBufferGetBaseAddress(m) {
      for y in stride(from: 0, to: h, by: 2) {
        let p = base.advanced(by: y * row).assumingMemoryBound(to: Float32.self)
        for x in stride(from: 0, to: w, by: 2) { area += Double(p[x]) }
      }
    }
    CVPixelBufferUnlockBaseAddress(m, .readOnly)
    if area > bestArea { bestArea = area; best = i }
  }
}
do {
  let pb = try obs.generateMaskedImage(ofInstances: IndexSet(integer: best), from: handler, croppedToInstancesExtent: false)
  let ci = CIImage(cvPixelBuffer: pb)
  try CIContext().writePNGRepresentation(of: ci, to: outURL, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
  print("found \(obs.allInstances.count), kept the largest")
} catch { fputs("could not write the cut-out: \(error)\n", stderr); exit(6) }
