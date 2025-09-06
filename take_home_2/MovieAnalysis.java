import java.io.IOException;
import java.util.*;
import org.apache.hadoop.conf.Configuration;
import org.apache.hadoop.fs.FileSystem;
import org.apache.hadoop.fs.Path;
import org.apache.hadoop.io.*;
import org.apache.hadoop.mapreduce.*;
import org.apache.hadoop.mapreduce.lib.input.*;
import org.apache.hadoop.mapreduce.lib.output.*;

public class MovieAnalysis {

    public static class AverageRatingMapper
        extends Mapper<LongWritable, Text, IntWritable, DoubleWritable> {

        private IntWritable movieId = new IntWritable();
        private DoubleWritable rating = new DoubleWritable();

        public void map(LongWritable key, Text value, Context context)
            throws IOException, InterruptedException {
            String line = value.toString();
            if (line.startsWith("userId")) return;

            String[] fields = line.split(",");
            if (fields.length >= 3) {
                try {
                    int movieIdValue = Integer.parseInt(fields[1]);
                    double ratingValue = Double.parseDouble(fields[2]);
                    movieId.set(movieIdValue);
                    rating.set(ratingValue);
                    context.write(movieId, rating);
                } catch (NumberFormatException e) {
                    // Skip malformed lines
                }
            }
        }
    }

    public static class AverageRatingReducer
        extends Reducer<IntWritable, DoubleWritable, IntWritable, Text> {

        public void reduce(
            IntWritable key,
            Iterable<DoubleWritable> values,
            Context context
        ) throws IOException, InterruptedException {
            double sum = 0.0;
            int count = 0;

            for (DoubleWritable value : values) {
                sum += value.get();
                count++;
            }

            if (count >= 50) {
                double average = sum / count;
                Text result = new Text(
                    String.format("%.2f\t%d", average, count)
                );
                context.write(key, result);
            }
        }
    }

    public static class TopMoviesMapper
        extends Mapper<LongWritable, Text, Text, Text> {

        private Text outputKey = new Text();
        private Text outputValue = new Text();

        public void map(LongWritable key, Text value, Context context)
            throws IOException, InterruptedException {
            String line = value.toString();
            String[] parts = line.split("\t");

            if (parts.length >= 3) {
                String movieId = parts[0];
                String avgRating = parts[1];
                String ratingCount = parts[2];

                outputKey.set(movieId);
                outputValue.set("RATING\t" + avgRating + "\t" + ratingCount);
                context.write(outputKey, outputValue);
            }
        }
    }

    public static class MovieInfoMapper
        extends Mapper<LongWritable, Text, Text, Text> {

        private Text outputKey = new Text();
        private Text outputValue = new Text();

        public void map(LongWritable key, Text value, Context context)
            throws IOException, InterruptedException {
            String line = value.toString();
            if (line.startsWith("movieId")) return;

            String[] fields = line.split(",(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)");
            if (fields.length >= 3) {
                String movieId = fields[0];
                String title = fields[1].replaceAll("\"", "");
                String genres = fields[2];

                outputKey.set(movieId);
                outputValue.set("MOVIE\t" + title + "\t" + genres);
                context.write(outputKey, outputValue);
            }
        }
    }

    public static class TopMoviesReducer
        extends Reducer<Text, Text, Text, Text> {

        private Map<String, List<MovieInfo>> genreMovies = new HashMap<>();

        private static class MovieInfo {

            String movieId;
            String title;
            double avgRating;
            int ratingCount;

            MovieInfo(
                String movieId,
                String title,
                double avgRating,
                int ratingCount
            ) {
                this.movieId = movieId;
                this.title = title;
                this.avgRating = avgRating;
                this.ratingCount = ratingCount;
            }
        }

        public void reduce(Text key, Iterable<Text> values, Context context)
            throws IOException, InterruptedException {
            String movieTitle = "";
            String genres = "";
            double avgRating = 0.0;
            int ratingCount = 0;
            boolean hasRating = false;
            boolean hasMovie = false;

            for (Text value : values) {
                String[] parts = value.toString().split("\t");
                if (parts[0].equals("RATING") && parts.length >= 3) {
                    avgRating = Double.parseDouble(parts[1]);
                    ratingCount = Integer.parseInt(parts[2]);
                    hasRating = true;
                } else if (parts[0].equals("MOVIE") && parts.length >= 3) {
                    movieTitle = parts[1];
                    genres = parts[2];
                    hasMovie = true;
                }
            }

            if (hasRating && hasMovie) {
                String[] genreList = genres.split("\\|");
                for (String genre : genreList) {
                    genre = genre.trim();
                    if (
                        !genre.isEmpty() && !genre.equals("(no genres listed)")
                    ) {
                        genreMovies
                            .computeIfAbsent(genre, k -> new ArrayList<>())
                            .add(
                                new MovieInfo(
                                    key.toString(),
                                    movieTitle,
                                    avgRating,
                                    ratingCount
                                )
                            );
                    }
                }
            }
        }

        protected void cleanup(Context context)
            throws IOException, InterruptedException {
            for (String genre : genreMovies.keySet()) {
                List<MovieInfo> movies = genreMovies.get(genre);
                movies.sort((a, b) -> Double.compare(b.avgRating, a.avgRating));

                int rank = 1;
                for (int i = 0; i < Math.min(10, movies.size()); i++) {
                    MovieInfo movie = movies.get(i);
                    String result = String.format(
                        "%d\t%s\t%.2f",
                        rank++,
                        movie.title,
                        movie.avgRating
                    );
                    context.write(new Text(genre), new Text(result));
                }
            }
        }
    }

    public static void main(String[] args) throws Exception {
        if (args.length != 3) {
            System.err.println(
                "Usage: MovieAnalysis <ratings_input> <movies_input> <output>"
            );
            System.exit(-1);
        }

        Configuration conf = new Configuration();

        Path tempOutput = new Path(args[2] + "_temp");
        Path finalOutput = new Path(args[2]);

        FileSystem fs = FileSystem.get(conf);
        if (fs.exists(tempOutput)) {
            fs.delete(tempOutput, true);
        }
        if (fs.exists(finalOutput)) {
            fs.delete(finalOutput, true);
        }

        Job job1 = Job.getInstance(conf, "average rating");
        job1.setJarByClass(MovieAnalysis.class);
        job1.setMapperClass(AverageRatingMapper.class);
        job1.setReducerClass(AverageRatingReducer.class);
        job1.setOutputKeyClass(IntWritable.class);
        job1.setOutputValueClass(DoubleWritable.class);

        FileInputFormat.addInputPath(job1, new Path(args[0]));
        FileOutputFormat.setOutputPath(job1, tempOutput);

        if (!job1.waitForCompletion(true)) {
            System.exit(1);
        }

        Job job2 = Job.getInstance(conf, "top movies by genre");
        job2.setJarByClass(MovieAnalysis.class);
        job2.setReducerClass(TopMoviesReducer.class);
        job2.setOutputKeyClass(Text.class);
        job2.setOutputValueClass(Text.class);

        MultipleInputs.addInputPath(
            job2,
            tempOutput,
            TextInputFormat.class,
            TopMoviesMapper.class
        );
        MultipleInputs.addInputPath(
            job2,
            new Path(args[1]),
            TextInputFormat.class,
            MovieInfoMapper.class
        );

        FileOutputFormat.setOutputPath(job2, finalOutput);

        System.exit(job2.waitForCompletion(true) ? 0 : 1);
    }
}
