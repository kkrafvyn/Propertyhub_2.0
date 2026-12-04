// Record only the explicitly selected USB iPhone display. Press Return to save.
import Foundation
import AVFoundation
import CoreMediaIO
import CoreImage
import ImageIO
let args = CommandLine.arguments
if args.count != 3 { exit(2) }
let destination = URL(fileURLWithPath: args[2])
if FileManager.default.fileExists(atPath: destination.path) { fputs("Output exists\n", stderr); exit(2) }
var address = CMIOObjectPropertyAddress(mSelector: CMIOObjectPropertySelector(kCMIOHardwarePropertyAllowScreenCaptureDevices), mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeGlobal), mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementMain))
var enabled: UInt32 = 1
let status = CMIOObjectSetPropertyData(CMIOObjectID(kCMIOObjectSystemObject), &address, 0, nil, UInt32(MemoryLayout<UInt32>.size), &enabled)
if status != 0 { exit(1) }
var wiredDisplay: AVCaptureDevice?
let discoveryDeadline = Date().addingTimeInterval(20)
while wiredDisplay == nil && Date() < discoveryDeadline {
 wiredDisplay = AVCaptureDevice.devices().first(where: { $0.uniqueID == args[1] && $0.hasMediaType(.muxed) })
 if wiredDisplay == nil { RunLoop.current.run(until: Date().addingTimeInterval(0.5)) }
}
guard let device = wiredDisplay else { fputs("No wired display after 20 seconds\n",stderr);exit(1) }
print("Video authorization status: \(AVCaptureDevice.authorizationStatus(for: .video).rawValue)");fflush(stdout)
let session = AVCaptureSession()
let queue = DispatchQueue(label: "physical-screen-frames")
final class Writer: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
 var writer: AVAssetWriter?
 var input: AVAssetWriterInput?
 var count = 0
 let imageContext = CIContext()
 func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
  do {
   guard CMSampleBufferDataIsReady(sample), let image = CMSampleBufferGetImageBuffer(sample) else { return }
   if count % 150 == 0, let preview = imageContext.createCGImage(CIImage(cvPixelBuffer: image), from: CIImage(cvPixelBuffer: image).extent) {
    let previewURL = URL(fileURLWithPath: ".tmp/physical-device/current-screen.jpg")
    if let file = CGImageDestinationCreateWithURL(previewURL as CFURL, "public.jpeg" as CFString, 1, nil) {
     CGImageDestinationAddImage(file, preview, [kCGImageDestinationLossyCompressionQuality:0.8] as CFDictionary)
     CGImageDestinationFinalize(file)
    }
   }
   if writer == nil {
    let w = CVPixelBufferGetWidth(image), h = CVPixelBufferGetHeight(image)
    let asset = try AVAssetWriter(outputURL: destination, fileType: .mov)
    let track = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey:w, AVVideoHeightKey:h])
    track.expectsMediaDataInRealTime = true
    guard asset.canAdd(track) else { throw NSError(domain:"capture",code:1) }
    asset.add(track);guard asset.startWriting() else { throw asset.error! }
    asset.startSession(atSourceTime: CMSampleBufferGetPresentationTimeStamp(sample));writer=asset;input=track
    print("RECORDING: \(w)x\(h) to \(destination.path)");fflush(stdout)
   }
   if input!.isReadyForMoreMediaData {
    guard input!.append(sample) else { throw writer!.error! }
    count += 1
    if count == 30 { print("30 frames captured");fflush(stdout) }
    if count % 600 == 0 { print("CAPTURE HEALTH: \(count) frames at \(ISO8601DateFormatter().string(from: Date()))");fflush(stdout) }
   }
  } catch { fputs("Capture error: \(error)\n",stderr);exit(1) }
 }
 func finish() {
  guard let writer=writer,let input=input else { fputs("No video frames received\n",stderr);exit(1) }
  input.markAsFinished();writer.finishWriting { print("SAVED: \(destination.path), frames=\(self.count), status=\(writer.status.rawValue)");fflush(stdout);exit(writer.status == .completed ? 0 : 1) }
 }
}
let receiver = Writer()
let observer = NotificationCenter.default.addObserver(forName: AVCaptureSession.runtimeErrorNotification, object: session, queue:nil) { n in print("SESSION ERROR at \(ISO8601DateFormatter().string(from: Date())): \(n.userInfo ?? [:])");fflush(stdout) }
do {
 let source = try AVCaptureDeviceInput(device:device)
 let output = AVCaptureVideoDataOutput()
 output.alwaysDiscardsLateVideoFrames=true
 output.videoSettings=[kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA]
 output.setSampleBufferDelegate(receiver,queue:queue)
 session.beginConfiguration();session.addInput(source);session.addOutput(output);session.commitConfiguration()
 print("Configured video-only capture. Waiting for frames…");fflush(stdout)
 DispatchQueue.global().async { session.startRunning() }
 DispatchQueue.global().async { _=readLine();session.stopRunning();queue.async { receiver.finish() } }
 RunLoop.main.run()
} catch { fputs("\(error)\n",stderr);exit(1) }
