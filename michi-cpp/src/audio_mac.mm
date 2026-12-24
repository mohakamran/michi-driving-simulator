// Sound on the Mac: the loudspeaker, the recorded voice and the system's own voice.
#include "mixer.h"
#import <AVFoundation/AVFoundation.h>

static AVAudioEngine *engine;
@interface Voice : NSObject <AVAudioPlayerDelegate>
@property NSMutableArray<NSURL *> *queue;
@property AVAudioPlayer *player;
@property AVSpeechSynthesizer *synth;
@property AVAudioPlayer *person;
@property int turn;
@end
@implementation Voice
- (instancetype)init {
  self = [super init];
  _queue = [NSMutableArray new];
  _synth = [AVSpeechSynthesizer new];
  return self;
}
- (void)next {
  if (!_queue.count) return;
  NSURL *u = _queue.firstObject;
  [_queue removeObjectAtIndex:0];
  _player = [[AVAudioPlayer alloc] initWithContentsOfURL:u error:nil];
  _player.delegate = self;
  _player.volume = sound.voiceVolume;
  [_player play];
}
- (void)audioPlayerDidFinishPlaying:(AVAudioPlayer *)p successfully:(BOOL)ok {
  if (p != _player) return;
  int turn = _turn;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 180 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{ if (turn == self->_turn) [self next]; });
}
- (BOOL)busy { return _player.playing || _queue.count || _synth.speaking; }
- (void)stop {
  _turn++;
  [_queue removeAllObjects];
  [_player stop];
  [_synth stopSpeakingAtBoundary:AVSpeechBoundaryImmediate];
}
@end
static Voice *voice;

void audioStart() {
  @autoreleasepool {
    voice = [Voice new];
    engine = [AVAudioEngine new];
    double sr = [engine.outputNode outputFormatForBus:0].sampleRate;
    if (sr < 8000) sr = 44100;
    mix.rate = (float)sr;
    AVAudioFormat *fm = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:sr channels:2];
    AVAudioSourceNode *src = [[AVAudioSourceNode alloc] initWithFormat:fm renderBlock:^OSStatus(BOOL *, const AudioTimeStamp *, AVAudioFrameCount n, AudioBufferList *o) {
      float *l = (float *)o->mBuffers[0].mData, *r = o->mNumberBuffers > 1 ? (float *)o->mBuffers[1].mData : l;
      mix.render(l, r, n);
      return noErr;
    }];
    [engine attachNode:src];
    [engine connect:src to:engine.mainMixerNode format:fm];
    if (getenv("MICHI_LOG")) // a check: how loud is it?
      [engine.mainMixerNode installTapOnBus:0 bufferSize:48000 format:nil block:^(AVAudioPCMBuffer *b, AVAudioTime *) {
        float top = 0, sum = 0;
        for (AVAudioFrameCount i = 0; i < b.frameLength; i++) { float v = b.floatChannelData[0][i]; top = std::max(top, std::abs(v)), sum += v * v; }
        fprintf(stderr, "sound level %.3f, peak %.3f\n", std::sqrt(sum / std::max(1u, b.frameLength)), top);
      }];
    NSError *e = nil;
    if (![engine startAndReturnError:&e]) fprintf(stderr, "sound: %s\n", e.localizedDescription.UTF8String);
    [NSNotificationCenter.defaultCenter addObserverForName:AVAudioEngineConfigurationChangeNotification object:engine queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *) { [engine startAndReturnError:nil]; }];
  }
}
void voiceStop() { [voice stop]; }
size_t voiceWaiting() { return voice.queue.count; }
void voiceQueue(const std::vector<std::string> &files) {
  if (voice.queue.count > 3) [voice.queue removeAllObjects];
  BOOL idle = !voice.busy;
  for (auto &f : files) [voice.queue addObject:[NSURL fileURLWithPath:@(f.c_str())]];
  if (idle) [voice next];
}
void voiceSpeak(const std::string &text, bool ja) {
  AVSpeechUtterance *u = [AVSpeechUtterance speechUtteranceWithString:@(text.c_str())];
  u.voice = [AVSpeechSynthesisVoice voiceWithLanguage:ja ? @"ja-JP" : @"en-GB"];
  u.volume = sound.voiceVolume;
  [voice.synth speakUtterance:u];
}
void personPlay(const std::string &file) {
  voice.person = [[AVAudioPlayer alloc] initWithContentsOfURL:[NSURL fileURLWithPath:@(file.c_str())] error:nil];
  voice.person.volume = sound.voiceVolume;
  [voice.person play];
}
