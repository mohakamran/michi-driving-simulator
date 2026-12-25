// Turns the shots of site.txt into files for the website.
//   site loop IN.mov OUT.mp4 WIDTH BITS FADE   a silent film that runs in a loop: its end melts into its beginning
//   site still IN.mov SECONDS OUT.jpg WIDTH QUALITY
import AVFoundation
import AppKit
import CoreImage
let a = Array(CommandLine.arguments.dropFirst())
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
if a[0] == "still" {
  let g = AVAssetImageGenerator(asset: asset); g.requestedTimeToleranceBefore = .zero; g.requestedTimeToleranceAfter = .zero
  let W = Double(a[4])!; g.maximumSize = CGSize(width: W, height: W)
  let c = try! g.copyCGImage(at: CMTime(seconds: Double(a[2])!, preferredTimescale: 600), actualTime: nil)
  try! NSBitmapImageRep(cgImage: c).representation(using: .jpeg, properties: [.compressionFactor: Double(a[5])!])!.write(to: URL(fileURLWithPath: a[3])); exit(0)
}
let W = Int(a[3])!, H = W * 9 / 16, bits = Int(a[4])!, fade = Int(Double(a[5])! * 30), ctx = CIContext()
let r = try! AVAssetReader(asset: asset), t = asset.tracks(withMediaType: .video)[0]
let o = AVAssetReaderTrackOutput(track: t, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]); r.add(o); r.startReading()
let out = URL(fileURLWithPath: a[2]); try? FileManager.default.removeItem(at: out)
let w = try! AVAssetWriter(outputURL: out, fileType: .mp4); w.shouldOptimizeForNetworkUse = true
let i = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: W, AVVideoHeightKey: H, AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: bits, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalKey: 90]])
let ad = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: i, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: W, kCVPixelBufferHeightKey as String: H])
w.add(i); w.startWriting(); w.startSession(atSourceTime: .zero)
let total = Int((asset.duration.seconds * 30).rounded()), s = CGFloat(W) / t.naturalSize.width
var first: [CGImage] = [], n = 0, k = 0
let area = CGRect(x: 0, y: 0, width: W, height: H)
while let b = o.copyNextSampleBuffer() { autoreleasepool {
  var im = CIImage(cvPixelBuffer: CMSampleBufferGetImageBuffer(b)!).transformed(by: CGAffineTransform(scaleX: s, y: s), highQualityDownsample: true)
  defer { n += 1 }
  if n < fade { first.append(ctx.createCGImage(im, from: area)!); return }
  let q = n - (total - fade)
  if q >= 0, q < first.count { im = im.applyingFilter("CIDissolveTransition", parameters: ["inputTargetImage": CIImage(cgImage: first[q]), "inputTime": Double(q + 1) / Double(fade)]) }
  var p: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool!, &p); ctx.render(im, to: p!, bounds: area, colorSpace: CGColorSpace(name: CGColorSpace.sRGB))
  while !i.isReadyForMoreMediaData { usleep(500) }
  ad.append(p!, withPresentationTime: CMTime(value: CMTimeValue(k), timescale: 30)); k += 1
} }
i.markAsFinished(); let d = DispatchSemaphore(value: 0); w.finishWriting { d.signal() }; d.wait(); print(a[2], k, "frames")
