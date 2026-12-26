# WebNet Builder

Design, train, and evaluate neural networks in your browser without writing code. Import a CSV, connect layers on a canvas, and watch training and validation metrics change with each epoch. TensorFlow.js runs the model on your device.

**[Open WebNet Builder](https://andreas-mueller.dev/project/neural-network-development-platform/)** · [Train your first model](#train-your-first-model) · [Run locally](#run-locally)

![WebNet Builder showing loss and accuracy for training and validation over 60 epochs](docs/images/training.png)

| Prepare the data | Design the network |
| --- | --- |
| [![Titanic data preview with Survived as the target and an 80/20 split](docs/images/dataset.png)](docs/images/dataset.png) | [![Two dense layers connected through a dropout layer between input and output](docs/images/modelling.png)](docs/images/modelling.png) |

<details>
<summary>Home and project workspace</summary>

| Home | Projects |
| --- | --- |
| ![WebNet Builder home page](docs/images/home.png) | ![Workspace for creating and opening projects](docs/images/projects.png) |

</details>

## Train your first model

Use the [Titanic CSV](data/titanic/titanic.csv) to predict passenger survival. Download the raw CSV from the link or use the file in your local checkout. In WebNet Builder, choose **Projects → New project** and give the project a name.

1. **Dataset** — Choose the file and click **Import CSV**. Under **Column encoding**, apply **Label Encoder** to `Sex` and **Standard Scaler** to `Fare`. Switch to **Processed** to inspect the result.
2. **Training setup** — Select only `Pclass`, `Sex`, `SibSp`, `Parch`, and `Fare` as inputs. Set `Survived` as the only target. The importer initially selects the last column, which is `Embarked` in this file. Keep the 80/20 split.
3. **Modeling** — Set the input shape to `5`, one value per input feature. Add a **Dense** layer with 32 units and ReLU activation. Connect **Input → Dense → Output** by dragging between the connection points. Set the output to one unit with sigmoid activation.
4. **Training** — Choose `adam`, a learning rate of `0.002`, and `logLoss`. Start with 20 epochs and a batch size of 32. Enable **Record Training**, **Loss Plot**, and **Accuracy Plot**, then click **Start Training**. If WebGPU is unavailable, select **CPU**.
5. **Evaluation** — Select the recorded run, click **Load Random Sample**, then **Predict**. Compare the prediction with the actual target. Try a second run with a different number of hidden units and compare the validation curves.

The screenshots show a separate experiment with 714 passengers whose ages were known. It combines `SibSp` and `Parch` into a single `Family` feature and uses two dense layers with dropout between them.

### Save or export your work

In the **Export** step, choose the format that fits what you want to do next.

| Action | Result |
| --- | --- |
| **Store in Browser** | Save the project in this browser's local storage. |
| **Export as ZIP** | Download a project archive. Keep **Export Everything** selected to include the dataset, network, training settings, and recorded runs. Restore it via **Projects → Import ZIP**. |
| **Export TensorFlow Model** | Download `model.json` and the model weights for use with TensorFlow.js. |

## Explore further

- **Playground** lets you experiment with layers and connections without saving a project. The builder supports dense, dropout, convolution, flatten, max pooling, and LSTM layers.
- **Column encoding** supports MinMax and standard scaling, label encoding, and one-hot encoding. When using one-hot encoding, count the resulting input columns in the processed preview to determine the input shape.
- **Training** supports WebGPU, WebGL, WebAssembly, and CPU backends. You can load a recorded model in **Evaluation** and enable **Continue Training** to reuse its weights.

| Exercise | Dataset | Target |
| --- | --- | --- |
| [Titanic survival classification](exercise/exercise_1_titanic.md) | [titanic.csv](data/titanic/titanic.csv) | `Survived` |
| [Boston housing regression](exercise/exercise_2_boston.md) | [boston.csv](data/boston_housing_prices/boston.csv) | `MEDV` |

For time series experiments, the repository also includes [Apple](data/stock_prices/apple.csv) and [Tesla](data/stock_prices/tesla.csv) stock prices.

## Run locally

Use Node.js **22.22.3** (pinned in [`.nvmrc`](.nvmrc)) and npm **8 or later**. The [frontend package](frontend/package.json) accepts Node.js `^22.22.3 || ^24.15.0 || >=26.0.0`.

From the repository root, run these commands to install the locked dependencies and start the Angular development server.

```sh
cd frontend
npm ci
npm start
```

Open [http://localhost:4200](http://localhost:4200). From `frontend/`, run `npm run lint` to check the code or `npm run build` to create a production build in `dist/webnet-builder-frontend/browser/`.

### Using Task

With [Task](https://taskfile.dev/) and Bash installed, run `task dev` from the repository root to install dependencies and start the same server. The [Node wrapper](scripts/node-run.sh) uses nvm or fnm when available. Run `task --list` for all commands.

### Using Docker Compose

Run one of the following commands from the repository root.

| Mode | Command | Open |
| --- | --- | --- |
| Development with live reload | `docker compose up` | [localhost:4200](http://localhost:4200) |
| Production build served by Nginx | `docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build` | [localhost:8080](http://localhost:8080) |

The equivalent Task commands are `task docker:dev` and `task docker:prod`. Stop the containers with `docker compose down` or `task docker:down`.

The production image serves files at `/`. For a deployment behind a reverse proxy, set `BASE_HREF` to the public path at build time and configure the proxy to strip that prefix before forwarding requests to Nginx. Include both the leading and trailing slashes.

```sh
BASE_HREF=/apps/neural-network/ task docker:prod
```

## Code overview

| Location | Contents |
| --- | --- |
| [Pages](frontend/src/app/pages) | Angular 22 and Angular Material views for Home, Projects, Playground, and the project workflow |
| [Core services](frontend/src/app/core/services) | CSV parsing with Papa Parse, preprocessing with Danfo.js, TensorFlow.js training, browser storage, and ZIP archives with JSZip |
| [Shared code](frontend/src/app/shared) | D3.js layer canvas, reusable components, Vega-Lite charts, and TensorFlow.js Vis model summaries |
| [Nginx](nginx/nginx.conf) | Static file serving and routing for the production container |

## License

[MIT](LICENSE)
