const gulp = require("gulp");

gulp.task("copySource", function () {
  return gulp
    .src(["./bin/**/*.js", "./src/**/*.js", "!./src/__tests__/**/*.js"], {
      base: ".",
    })
    .pipe(gulp.dest("dist"));
});

gulp.task("copyPackageJson", function () {
  return gulp.src(["./package.json", "./README.md"]).pipe(gulp.dest("./dist/"));
});

gulp.task("build", gulp.series("copySource", "copyPackageJson"));
