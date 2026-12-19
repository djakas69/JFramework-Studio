import { Component } from '@angular/core';
import { capabilities, challenges, principles, process, results } from './home-content';

@Component({
  selector: 'studio-home',
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  protected readonly capabilities = capabilities;
  protected readonly challenges = challenges;
  protected readonly principles = principles;
  protected readonly process = process;
  protected readonly results = results;
}
