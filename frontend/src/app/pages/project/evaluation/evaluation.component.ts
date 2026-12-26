import {ChangeDetectionStrategy, Component, ElementRef, EventEmitter, OnDestroy, Output, ViewChild} from '@angular/core';
import {ProjectService} from "../../../core/services/project.service";
import {TrainingRecords} from "../../../core/interfaces/project";
import {MatSelectionList} from "@angular/material/list";
import {MachineLearningService} from "../../../core/services/machine-learning.service";
import {ModelBuilderService} from "../../../core/services/model-builder.service";
import {MatDialog} from "@angular/material/dialog";
import {MessageDialogComponent} from "../../../shared/components/message-dialog/message-dialog.component";
import {areBuilderEqual} from "../../../shared/utils";
import * as tf from "../../../shared/tensorflow";
import * as dfd from 'danfojs';

@Component({
    selector: 'app-evaluation',
    templateUrl: './evaluation.component.html',
    styleUrls: ['./evaluation.component.scss'],
    standalone: false,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class EvaluationComponent implements OnDestroy {
  @Output() navigateToTraining = new EventEmitter<void>();
  @ViewChild('lossContainer', {static: false}) lossContainer!: ElementRef<HTMLElement>;
  @ViewChild('accuracyContainer', {static: false}) accuracyContainer!: ElementRef<HTMLElement>;
  @ViewChild('trainHistoryList') trainHistoryList: MatSelectionList | undefined;
  private resizeObserver?: ResizeObserver;
  private plotResizeTimer?: ReturnType<typeof setTimeout>;
  selectedRecord: TrainingRecords | null = null;
  trainingRecords: TrainingRecords[];
  isSelectedRecordAlreadyLoaded: boolean = false;
  inputColumns: string[] = [];
  sample: dfd.DataFrame|null = null;
  tempSample: Record<string, any> = {};
  prediction: string = "-";
  target: string = "-";

  constructor(public projectService: ProjectService,
              private ml: MachineLearningService,
              private modelBuilderService: ModelBuilderService,
              private dialog: MatDialog) {
    this.trainingRecords = this.projectService.trainingRecords();
  }

  async ngOnInit() {
    this.isSelectedRecordAlreadyLoaded = areBuilderEqual(this.selectedRecord?.builder, this.projectService.builder());
    this.inputColumns = this.projectService.dataset().inputColumns;
    this.loadRandomDataSample();
  }

  async ngAfterViewInit() {
    await this.getSelectedContent();
    this.observePlotResize();
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    if (this.plotResizeTimer) {
      clearTimeout(this.plotResizeTimer);
    }
  }

  private observePlotResize(): void {
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver(() => {
      if (!this.selectedRecord) {
        return;
      }
      if (this.plotResizeTimer) {
        clearTimeout(this.plotResizeTimer);
      }
      this.plotResizeTimer = setTimeout(() => void this.schedulePlotRender(), 150);
    });

    if (this.lossContainer?.nativeElement) {
      this.resizeObserver.observe(this.lossContainer.nativeElement);
    }
    if (this.accuracyContainer?.nativeElement) {
      this.resizeObserver.observe(this.accuracyContainer.nativeElement);
    }
  }

  async getSelectedContent() {
    const selectedOption = this.trainHistoryList?.selectedOptions.selected[0];
    if (selectedOption) {
      this.selectedRecord = selectedOption.value;
      this.isSelectedRecordAlreadyLoaded = areBuilderEqual(this.selectedRecord?.builder, this.projectService.builder());
      await this.schedulePlotRender();
    }
  }

  private schedulePlotRender(): Promise<void> {
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(async () => {
          await this.displayLossPlot();
          await this.displayAccuracyPlot();
          resolve();
        });
      });
    });
  }

  async displayLossPlot() {
    if (!this.lossContainer?.nativeElement) {
      return;
    }
    if (this.selectedRecord?.history.loss && this.selectedRecord?.history.val_loss) {
      const values = [this.selectedRecord.history.loss, this.selectedRecord.history.val_loss];
      const series = ['Training', 'Validation'];
      const options = {
        xLabel: "Epoch",
        yLabel: "Loss",
      }
      await this.ml.renderPlot(this.lossContainer.nativeElement, values, series, options)
    } else {
      this.lossContainer.nativeElement.innerHTML = '';
    }
  }

  async displayAccuracyPlot() {
    if (!this.accuracyContainer?.nativeElement) {
      return;
    }
    if (this.selectedRecord?.history.acc && this.selectedRecord?.history.val_acc) {
      const values = [this.selectedRecord.history.acc, this.selectedRecord.history.val_acc];
      const series = ['Training', 'Validation'];
      const options = {
        xLabel: "Epoch",
        yLabel: "Accuracy",
      }
      await this.ml.renderPlot(this.accuracyContainer.nativeElement, values, series, options);
    } else {
      this.accuracyContainer.nativeElement.innerHTML = '';
    }
  }

  loadTrainingRecord(): void {
    const record = this.selectedRecord;
    if (record?.builder && record?.config) {
      this.modelBuilderService.isInitialized = false;
      this.projectService.builder.set(record.builder);
      this.projectService.trainConfig.set(record.config);
      this.isSelectedRecordAlreadyLoaded = true;
      this.dialog.open(MessageDialogComponent, {
        maxWidth: '600px',
        data: {
          title: 'Successfully loaded',
          message: 'Model and its Configuration loaded successfully. You are now able to check out the model in the Modeling-Section or start the Training in the Training-Section.',
          warning: false
        }
      });
    } else {
      this.dialog.open(MessageDialogComponent, {
        maxWidth: '600px',
        data: {
          title: 'Loading Failed',
          message: 'The Record is not loaded. This Record seems to be corrupted.',
          warning: true
        },
      });
    }
  }

  async predict() {
    if (this.sample && this.sample.shape[0] !== 0) {
      await tf.ready();
      await this.projectService.getDataframe();
      const preprocessData = this.projectService.preprocessData(this.sample, false);

      const [X, Y] = await this.ml.extractFeaturesAndTargets(preprocessData);
      const reshapedX = this.ml.reshapeTensors(X);

      if (reshapedX) {
        this.prediction = this.ml.predict(reshapedX);
        this.target = Y.dataSync()[0].toString();
      } else {
        this.dialog.open(MessageDialogComponent, {
          maxWidth: '600px',
          data: {
            title: 'Predicting Failed',
            message: 'Make sure that your model and dataset are loaded correctly.',
            warning: true
          },
        });
      }
    }
  }

  loadRandomDataSample(): void {
    const dataset = this.projectService.dataset();
    const df = new dfd.DataFrame(dataset.data);
    const columns =  [...this.inputColumns, ...this.projectService.dataset().targetColumns];

    this.sample = df.loc({rows: [Math.floor(Math.random() * df.shape[0])],
      columns: columns});
    this.inputColumns.forEach(column => {
      this.tempSample[column] = this.sample![column].values[0]; // Assuming single-row DataFrame
    });
  }

  onInputChange(column: string) {
    if (this.sample) {
      this.sample[column].values[0] = this.tempSample[column];
    }
  }
}
