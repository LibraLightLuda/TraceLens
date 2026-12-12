package io.github.libralightluda.tracelens;
import java.nio.channels.FileChannel;
import java.nio.file.*;
public class CheckVision {
 public static void main(String[] args) throws Exception {
  try(FileChannel f=FileChannel.open(Paths.get(args[0]), StandardOpenOption.READ)) {
   double prob=Vision.run(f.map(FileChannel.MapMode.READ_ONLY,0,f.size()),Files.readAllBytes(Paths.get(args[1])));
   if(!Double.isFinite(prob))throw new AssertionError();
   System.out.println(prob);
  }
 }
}
