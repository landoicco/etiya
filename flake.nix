{
  description = "Development environment for Etiya";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = nixpkgs.legacyPackages.${system};

        # Tool groups, combined by the shells below. Adding a tool happens in one place only
        tools = {
          java = with pkgs; [ jdk21 maven ];
          container = with pkgs; [ docker docker-compose ];
          testing = [ pkgs.bruno-cli ];
          # The frontend in web/; npm ships with Node
          web = [ pkgs.nodejs ];
          # The CDK CLI is a Node.js tool, and CDK Java apps also need Node to synth.
          # graphviz renders the architecture diagram from the synthesized stack
          cloud = with pkgs; [ aws-cdk-cli nodejs awscli2 graphviz ];
          # Pull requests, CI runs and releases from the terminal
          github = [ pkgs.gh ];
        };

        # What each group reports when entering a shell
        versions = {
          java = ''
            echo "☕ Java:  $(java -version 2>&1 | head -n 1)"
            echo "🛠️ Maven: $(mvn -v | head -n 1 | cut -d' ' -f1-3)"
          '';
          container = ''
            echo "🐳 Docker: $(docker --version)"
          '';
          testing = ''
            echo "🐶 Bruno CLI: $(bru --version 2>/dev/null || echo "unknown")"
          '';
          web = ''
            echo "🟩 Node:  $(node --version), npm $(npm --version)"
          '';
          cloud = ''
            echo "☁️ AWS CLI: $(aws --version 2>&1 | cut -d' ' -f1)"
            echo "🏗️ AWS CDK CLI: ${pkgs.aws-cdk-cli.version}"
          '';
          github = ''
            echo "🐙 GitHub CLI: $(gh --version | head -n 1)"
          '';
        };

        mkEtiyaShell = { name, purpose, groups }:
          pkgs.mkShell {
            packages = builtins.concatLists (map (group: tools.${group}) groups);

            shellHook = ''
              ${pkgs.lib.optionalString (builtins.elem "java" groups)
                ''export JAVA_HOME="${pkgs.jdk21.home}"''}

              echo "========================================================="
              echo "🏋️ Etiya · ${name} — ${purpose}"
              ${builtins.concatStringsSep "\n" (map (group: versions.${group}) groups)}
              echo "========================================================="
            '';
          };
      in
      {
        # nix develop          -> default
        # nix develop .#dev    -> pick a specific shell
        devShells = {
          default = mkEtiyaShell {
            name = "default";
            purpose = "every tool";
            groups = [ "java" "container" "testing" "web" "cloud" "github" ];
          };

          dev = mkEtiyaShell {
            name = "dev";
            purpose = "build, run and test locally";
            groups = [ "java" "container" "testing" "web" "github" ];
          };

          infra = mkEtiyaShell {
            name = "infra";
            purpose = "synth and deploy with the CDK";
            groups = [ "java" "cloud" ];
          };

          run = mkEtiyaShell {
            name = "run";
            purpose = "just start the app";
            groups = [ "container" ];
          };

          # Used by GitHub Actions. Docker and gh come from the runner
          ci = mkEtiyaShell {
            name = "ci";
            purpose = "what GitHub Actions runs";
            groups = [ "java" "testing" "web" "cloud" ];
          };
        };
      }
    );
}
