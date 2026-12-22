import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsInt, Max, Min, ValidateIf } from 'class-validator';
import { ORAL_HELPS, type OralHelp } from 'src/component/student-game/oral.rules';

const DAY_MS = 86_400_000;

/** How the tower was played: the server plays it again to count the points. */
export class FinishGameDto {
  @ApiProperty({ type: [Number], description: 'For each book, the milliseconds before the tap' })
  @IsArray()
  @ArrayMaxSize(2000)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(DAY_MS, { each: true })
  taps: number[];
}

export class AnswerOralDto {
  @ApiProperty({ description: 'The question answered, as numbered by the server' })
  @IsInt()
  @Min(1)
  step: number;

  @ApiProperty({ nullable: true, type: Number, description: 'Place of the chosen answer (0 to 3), null when the time ran out' })
  @ValidateIf((dto: AnswerOralDto) => dto.choice !== null)
  @IsInt()
  @Min(0)
  @Max(3)
  choice: number | null;
}

export class OralHelpDto {
  @ApiProperty({ enum: ORAL_HELPS })
  @IsIn(ORAL_HELPS)
  help: OralHelp;
}
