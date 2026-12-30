# Guard every workflow, including PR targets and matrix overrides. An unknown
# expression or reusable call needs review before it can choose a runner.
require "yaml"

hosted = %w[ubuntu-latest ubuntu-slim macos-latest windows-latest]
Dir.glob(".github/workflows/*.{yml,yaml}").each do |file|
  workflow = YAML.safe_load_file(file, aliases: true)
  workflow.fetch("jobs").each do |id, job|
    runner = job.fetch("runs-on")
    next if hosted.include?(runner)
    if runner == "${{ matrix.os }}"
      matrix = job.fetch("strategy").fetch("matrix")
      labels = matrix.fetch("os", []) + matrix.fetch("include", []).map { |row| row.fetch("os") }
      next if !labels.empty? && (labels - hosted).empty?
    end
    abort "Unexpected runner in #{file} / #{id}"
  end
end
