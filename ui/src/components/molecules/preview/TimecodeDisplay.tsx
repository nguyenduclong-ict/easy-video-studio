interface TimecodeDisplayProps {
  currentTime: number;
  duration: number;
}

const formatClock = (seconds: number) => {
  const safeSeconds = Math.max(0, seconds);
  const totalSeconds = Math.floor(safeSeconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  const centiseconds = Math.floor((safeSeconds - totalSeconds) * 100);
  return `${minutes.toString().padStart(2, "0")}:${remainingSeconds
    .toString()
    .padStart(2, "0")}.${centiseconds.toString().padStart(2, "0")}`;
};

const TimecodeDisplay: React.FC<TimecodeDisplayProps> = ({
  currentTime,
  duration,
}) => (
  <div className="text-[10px] font-mono font-black text-pink-500 bg-pink-500/5 px-2 py-0.5 rounded border border-pink-500/10 shadow-sm">
    {formatClock(currentTime)} / {formatClock(duration)}
  </div>
);

export default TimecodeDisplay;
