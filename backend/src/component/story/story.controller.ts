import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as swagger from '@nestjs/swagger';
import { Response } from 'express';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { assertValidImageFile, validateImgOnly } from 'src/common/validators/file.validator';
import { validateBody } from 'src/component/pos/pos.utils';
import { ListStoriesDto, PostStoryDto, ReactStoryDto, ReportStoryDto } from 'src/dto/story/story.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { sendStoryPhoto } from './story-photo.response';
import { StoryService } from './story.service';

@swagger.ApiTags('student-stories')
@Controller('student/stories')
@Roles({ roles: ['STUDENT'] })
@swagger.ApiBearerAuth('Authorization')
export class StoryController {
  constructor(private readonly stories: StoryService) {}

  @Get()
  @swagger.ApiOperation({ summary: 'Stories of the last 24 hours' })
  feed(@Req() req: IRequest, @Res() res: Response) {
    return this.answer(res, () => this.stories.feed(req.user.id));
  }

  @Post()
  @swagger.ApiOperation({ summary: 'Post a photo for 24 hours' })
  @swagger.ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', validateImgOnly))
  async post(@Req() req: IRequest, @Res() res: Response, @UploadedFile() file: Express.Multer.File, @Body() body: PostStoryDto) {
    const dto = await validateBody(PostStoryDto, body ?? {}, res);
    if (!dto) return undefined;
    return this.answer(res, () => {
      assertValidImageFile(file);
      return this.stories.post(req.user.id, file.buffer, dto);
    });
  }

  @Get('archive')
  @swagger.ApiOperation({ summary: 'All my stories, ended ones included' })
  async archive(@Req() req: IRequest, @Res() res: Response, @Query() query: ListStoriesDto) {
    const dto = await validateBody(ListStoriesDto, query, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.stories.archive(req.user.id, dto.page ?? 1));
  }

  @Post('unmute')
  @swagger.ApiOperation({ summary: 'Show again everyone I had hidden' })
  unmute(@Req() req: IRequest, @Res() res: Response) {
    return this.answer(res, () => this.stories.unmuteAll(req.user.id));
  }

  @Get(':id/photo')
  async photo(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return sendStoryPhoto(res, () => this.stories.photo(req.user.id, id));
  }

  @Get(':id/viewers')
  @swagger.ApiOperation({ summary: 'Who saw my story' })
  viewers(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.stories.viewers(req.user.id, id));
  }

  @Post(':id/seen')
  seen(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.stories.seen(req.user.id, id));
  }

  @Post(':id/react')
  async react(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReactStoryDto) {
    const dto = await validateBody(ReactStoryDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.stories.react(req.user.id, id, dto.reaction));
  }

  @Post(':id/report')
  async report(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReportStoryDto) {
    const dto = await validateBody(ReportStoryDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.stories.report(req.user.id, id, dto.reason));
  }

  @Post(':id/mute')
  @swagger.ApiOperation({ summary: "Hide this person's stories" })
  mute(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.stories.mute(req.user.id, id));
  }

  @Post(':id/remove')
  @swagger.ApiOperation({ summary: 'Delete my story' })
  remove(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.stories.remove(req.user.id, id));
  }

  private async answer(res: Response, run: () => Promise<unknown>) {
    try {
      const data = (await run()) ?? null;
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
